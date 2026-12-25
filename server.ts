import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import http from 'http';
import zlib from 'zlib';
import { execFile } from 'child_process';
import { createServer as createViteServer } from 'vite';

const getCurrentDir = () => {
  if (typeof __dirname !== 'undefined') return __dirname;
  return process.cwd();
};

const currentDir = getCurrentDir();
const projectRoot = path.basename(currentDir) === 'dist' ? path.resolve(currentDir, '..') : currentDir;

for (const envPath of [
  path.resolve(projectRoot, '.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(currentDir, '.env'),
  '/opt/basepanel/.env',
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}
dotenv.config();

import { initDatabase, findUserById, findUserByUsername, getEffectivePolicyForUser } from './server/db';
import { verifyToken } from './server/auth';
import { apiRouter } from './server/routes';
import { setupCommsWebSocket } from './server/commsWs';
import { commsRouter } from './server/commsRoutes';
import { initCommsIntegration } from './server/commsService';
import { profileRouter } from './server/profileRoutes';
import { initPanelSessionsService } from './server/panelSessionService';
import { approvalRouter } from './server/approvalRoutes';
import { startApprovalJitExpiryDaemon } from './server/approvalService';
import { startBackupSchedulerDaemon } from './server/backupScheduler';
import { startAuditReportSchedulerDaemon } from './server/auditReportScheduler';
import { startLogRetentionDaemon } from './server/logRetentionDaemon';
import { externalApiRouter } from './server/externalApiRoutes';
import { visitorRouter } from './server/visitorRoutes';
import { initVisitorTables } from './server/visitorDb';
import { incidentRouter } from './server/incidentRoutes';
import { initIncidentTables } from './server/incidentDb';
import { parkingRouter } from './server/parkingRoutes';
import { initParkingTables } from './server/parkingDb';
import { movementRouter } from './server/movementRoutes';
import { initMovementTables } from './server/movementDb';
import { patrolRouter } from './server/patrolRoutes';
import { initPatrolTables } from './server/patrolDb';
import { keyRouter } from './server/keyRoutes';
import { initKeyTables } from './server/keyDb';
import { emergencyRouter } from './server/emergencyRoutes';
import { initEmergencyTables } from './server/emergencyDb';
import { commandCenterRouter } from './server/commandCenterRoutes';
import { initCommandCenterStore } from './server/commandCenterDb';
import { workflowRouter } from './server/workflowRoutes';
import { initWorkflowTables } from './server/workflowDb';
import { initServerTime } from './server/serverTimeManager';
import {
  getUpdateChannelStatusDto,
  importUpdateKeyFile,
  reverifyActiveUpdateChannel,
  clearUpdateChannelConfig,
  resolveActiveUpdateChannel,
  buildGitAuthExtraHeader,
  fetchRemoteReleaseMetadata,
  sanitizeUpdateText,
} from './server/updateChannelConfig';
import { renderStandaloneErrorHtml, SUPPORTED_ERROR_CODES, SupportedErrorCode } from './server/errorPagesHtml';
import { APP_VERSION, RELEASE_HISTORY } from './src/version';

function getPort(): number {
  if (process.env.APP_PORT) {
    const val = parseInt(process.env.APP_PORT, 10);
    if (!Number.isNaN(val) && val > 0) return val;
  }
  if (process.env.FRONTEND_PORT) {
    const val = parseInt(process.env.FRONTEND_PORT, 10);
    if (!Number.isNaN(val) && val > 0) return val;
  }
  if (process.env.PORT && process.env.PORT !== '8080') {
    const val = parseInt(process.env.PORT, 10);
    if (!Number.isNaN(val) && val > 0) return val;
  }
  return 3000;
}

const PORT = getPort();
const HOST = process.env.HOST || '0.0.0.0';
const GITHUB_REPO_RAW = (process.env.GITHUB_REPO || 'shahbazimasoud/NexORA').trim();
const GITHUB_REPO = /shahbazimasoud\/(basepanel|net-management)/i.test(GITHUB_REPO_RAW)
  ? 'shahbazimasoud/NexORA'
  : GITHUB_REPO_RAW;
const GITHUB_BRANCH_RAW = (process.env.GITHUB_BRANCH || '').trim();
const GITHUB_BRANCH =
  GITHUB_BRANCH_RAW &&
  !GITHUB_BRANCH_RAW.startsWith('-') &&
  !GITHUB_BRANCH_RAW.includes('..') &&
  /^[A-Za-z0-9._/-]+$/.test(GITHUB_BRANCH_RAW) &&
  !(GITHUB_REPO.toLowerCase().endsWith('/nexora') && GITHUB_BRANCH_RAW === 'master')
    ? GITHUB_BRANCH_RAW
    : 'main';
const GZIP_MIN_BYTES = 1024;

function executeCommand(
  file: string,
  args: string[],
  cwd: string,
  timeoutMs = 120000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { cwd, timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(err);
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function isSafeBranchName(branch: string): boolean {
  return Boolean(branch) && !branch.startsWith('-') && !branch.includes('..') && /^[A-Za-z0-9._/-]+$/.test(branch);
}

function isAllowedUpstreamUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'github.com';
  } catch {
    return false;
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function parseErrorCode(code: string): SupportedErrorCode | null {
  const num = parseInt(code, 10);
  return (SUPPORTED_ERROR_CODES as number[]).includes(num) ? (num as SupportedErrorCode) : null;
}

async function resolveSuperAdmin(req: Request): Promise<any | null> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded) return null;
  const user =
    (decoded.userId ? await findUserById(decoded.userId) : null) ||
    (decoded.username ? await findUserByUsername(decoded.username) : null);
  if (!user) return null;
  const policy = await getEffectivePolicyForUser(user).catch(() => null);
  const roleLow = String(user.role || '').toLowerCase();
  const isSuper =
    roleLow === 'super_admin' ||
    roleLow === 'super administrator' ||
    user.id === 'user-admin' ||
    user.isSuperAdmin === true ||
    user.is_builtin === true ||
    policy?.isSuperAdmin === true ||
    String(user.username || '').toLowerCase() === String(process.env.ADMIN_USERNAME || 'admin').toLowerCase();
  return isSuper ? user : null;
}

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      app: 'NEXORA',
      version: APP_VERSION,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Update channel endpoints
  app.get('/api/system/update-channel/status', async (req: Request, res: Response) => {
    const admin = await resolveSuperAdmin(req);
    if (!admin) return res.status(403).json({ success: false, error: 'Super Admin required' });
    try {
      const status = await getUpdateChannelStatusDto(projectRoot);
      return res.json({ success: true, ...status });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to read update channel status' });
    }
  });

  app.post('/api/system/update-channel/upload', async (req: Request, res: Response) => {
    const admin = await resolveSuperAdmin(req);
    if (!admin) return res.status(403).json({ success: false, error: 'Super Admin required' });
    try {
      const rawContent = String(req.body?.content || req.body?.rawContent || req.body?.fileContent || '');
      const result = await importUpdateKeyFile({
        projectRoot,
        content: rawContent,
        filename: req.body?.fileName || req.body?.filename,
        updatedBy: admin.username || admin.email || 'super_admin',
      });
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err?.message || 'Failed to save update channel bundle' });
    }
  });

  app.post('/api/system/update-channel/verify', async (req: Request, res: Response) => {
    const admin = await resolveSuperAdmin(req);
    if (!admin) return res.status(403).json({ success: false, error: 'Super Admin required' });
    try {
      const result = await reverifyActiveUpdateChannel(
        projectRoot,
        admin.username || admin.email || 'super_admin'
      );
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Verification failed' });
    }
  });

  app.delete('/api/system/update-channel', async (req: Request, res: Response) => {
    const admin = await resolveSuperAdmin(req);
    if (!admin) return res.status(403).json({ success: false, error: 'Super Admin required' });
    try {
      const status = await clearUpdateChannelConfig(projectRoot);
      return res.json({ success: true, ...status });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to clear update channel' });
    }
  });

  app.get('/api/system/releases', (_req: Request, res: Response) => {
    res.json({
      success: true,
      currentVersion: APP_VERSION,
      releases: RELEASE_HISTORY,
    });
  });

  app.get('/api/system/check-update', async (req: Request, res: Response) => {
    const admin = await resolveSuperAdmin(req);
    if (!admin) return res.status(403).json({ success: false, error: 'Super Admin required' });

    const checkedAt = new Date().toISOString();
    try {
      const channel = await resolveActiveUpdateChannel(projectRoot);
      const effectiveBranch = isSafeBranchName(channel.branch) ? channel.branch : GITHUB_BRANCH;

      if (String(req.query.simulate || '').toLowerCase() === 'true') {
        const parts = APP_VERSION.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
        const simulatedVersion = `${parts[0] || 1}.${parts[1] || 0}.${(parts[2] || 0) + 1}`;
        return res.json({
          success: true,
          currentVersion: APP_VERSION,
          latestVersion: simulatedVersion,
          hasUpdate: true,
          releaseNote: {
            version: simulatedVersion,
            releaseDate: checkedAt.split('T')[0],
            type: 'patch',
            title: `پیش‌نمایش به‌روزرسانی v${simulatedVersion}`,
            title_en: `Simulated Update Preview v${simulatedVersion}`,
            changes: ['بررسی آزمایشی فرآیند دریافت نسخه جدید پنل'],
            changes_en: ['Simulated preview of the panel update workflow'],
          },
          requiresKey: false,
          keyConfigured: channel.configured,
          keyFingerprint: channel.keyFingerprint,
          checkedAt,
        });
      }

      const meta = await fetchRemoteReleaseMetadata({
        ...channel,
        branch: effectiveBranch,
      });

      const localCommitSha = await executeCommand('git', ['rev-parse', 'HEAD'], projectRoot, 5000)
        .then((r) => r.stdout.trim())
        .catch(() => null);

      const resolvedLatestVersion = String(
        meta.latestVersion || meta.releaseNote?.version || APP_VERSION
      ).replace(/^v/i, '');
      const hasNewSemver = compareSemver(resolvedLatestVersion, APP_VERSION) > 0;
      let hasNewCommit = false;
      if (
        meta.remoteCommitSha &&
        /^[0-9a-f]{7,40}$/i.test(meta.remoteCommitSha) &&
        localCommitSha &&
        /^[0-9a-f]{7,40}$/i.test(localCommitSha) &&
        meta.remoteCommitSha !== localCommitSha
      ) {
        hasNewCommit = await executeCommand(
          'git',
          ['merge-base', '--is-ancestor', meta.remoteCommitSha, 'HEAD'],
          projectRoot,
          5000
        )
          .then(() => false)
          .catch(() => true);
      }

      const hasUpdate = Boolean(meta.ok && (hasNewSemver || hasNewCommit));

      return res.json({
        success: true,
        currentVersion: APP_VERSION,
        latestVersion: resolvedLatestVersion,
        hasUpdate,
        releaseNote: meta.releaseNote || null,
        localCommitSha: localCommitSha || null,
        remoteCommitSha: meta.remoteCommitSha || null,
        commitMessage: meta.commitMessage ? sanitizeUpdateText(meta.commitMessage, [channel.token]) : null,
        requiresKey: Boolean(meta.authRequired),
        keyConfigured: channel.configured,
        keyFingerprint: channel.keyFingerprint,
        branch: effectiveBranch,
        checkedAt,
        ...(meta.ok
          ? {}
          : {
              error: meta.errorEn ? sanitizeUpdateText(meta.errorEn, [channel.token]) : 'Unable to check for updates.',
              errorFa: meta.errorFa || 'بررسی نسخه جدید ناموفق بود.',
            }),
      });
    } catch (err: any) {
      return res.json({
        success: true,
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        hasUpdate: false,
        releaseNote: null,
        requiresKey: false,
        checkedAt,
        error: sanitizeUpdateText(err?.message || 'Unable to check for updates.'),
        errorFa: 'خطا در بررسی نسخه جدید از سرور به‌روزرسانی.',
      });
    }
  });

  app.post('/api/system/perform-update', async (req: Request, res: Response) => {
    const admin = await resolveSuperAdmin(req);
    if (!admin) return res.status(403).json({ success: false, error: 'Super Admin required' });
    const logs: string[] = [];
    let channelToken = '';
    try {
      const channel = await resolveActiveUpdateChannel(projectRoot);
      channelToken = channel.token || '';
      const targetBranch = isSafeBranchName(channel.branch) ? channel.branch : GITHUB_BRANCH;
      const targetUrl = isAllowedUpstreamUrl(channel.cleanHttpsUrl)
        ? channel.cleanHttpsUrl
        : `https://github.com/${GITHUB_REPO.replace(/\.git$/i, '')}.git`;

      if (!isAllowedUpstreamUrl(targetUrl)) {
        return res.status(400).json({
          success: false,
          logs,
          error: 'Configured update source URL is not allowed.',
          errorFa: 'آدرس منبع به‌روزرسانی مجاز نیست.',
        });
      }

      const gitPrefix = channelToken
        ? ['-c', `http.extraheader=${buildGitAuthExtraHeader(channelToken)}`]
        : [];

      logs.push(`Starting NEXORA update from branch ${targetBranch}...`);
      await executeCommand('git', [...gitPrefix, 'fetch', '--no-tags', targetUrl, targetBranch], projectRoot, 60000);

      await executeCommand('git', ['checkout', '--', 'backend/database_store.json'], projectRoot, 5000).catch(() => {});

      const currentBranch = await executeCommand('git', ['rev-parse', '--abbrev-ref', 'HEAD'], projectRoot, 5000)
        .then((r) => r.stdout.trim())
        .catch(() => '');

      if (currentBranch === targetBranch) {
        await executeCommand('git', ['merge', '--ff-only', 'FETCH_HEAD'], projectRoot, 30000);
      } else {
        const branchExists = await executeCommand(
          'git',
          ['show-ref', '--verify', '--quiet', `refs/heads/${targetBranch}`],
          projectRoot,
          5000
        )
          .then(() => true)
          .catch(() => false);

        if (branchExists) {
          await executeCommand('git', ['checkout', targetBranch], projectRoot, 30000);
          await executeCommand('git', ['merge', '--ff-only', 'FETCH_HEAD'], projectRoot, 30000);
        } else {
          await executeCommand('git', ['checkout', '-B', targetBranch, 'FETCH_HEAD'], projectRoot, 30000);
        }
      }
      logs.push('Repository updated.');

      if (req.body?.clean === true) {
        fs.rmSync(path.join(projectRoot, 'node_modules', '.vite'), { recursive: true, force: true });
        fs.rmSync(path.join(projectRoot, 'dist'), { recursive: true, force: true });
        logs.push('Cleared build caches.');
      }

      await executeCommand('npm', ['install', '--no-audit', '--no-fund'], projectRoot, 180000);
      logs.push('Dependencies updated.');
      await executeCommand('npm', ['run', 'build'], projectRoot, 180000);
      logs.push('Production build completed.');

      return res.json({
        success: true,
        logs: logs.map((line) => sanitizeUpdateText(line, [channelToken])),
        message: 'Update completed. Restart panel service to apply.',
      });
    } catch (err: any) {
      const safeError = sanitizeUpdateText(err?.stderr || err?.message || 'Update failed', [channelToken]);
      const isAuthFailure = /401|403|Authentication failed|could not read Username|terminal prompts disabled|Repository not found/i.test(safeError);
      return res.status(isAuthFailure ? 401 : 500).json({
        success: false,
        logs: logs.map((line) => sanitizeUpdateText(line, [channelToken])),
        error: safeError,
        errorFa: isAuthFailure
          ? 'احراز هویت برای دریافت به‌روزرسانی ناموفق بود. لطفاً کلید مجوز (.txt) معتبر را بارگذاری کنید.'
          : 'فرآیند به‌روزرسانی با خطا مواجه شد. لطفاً لاگ خروجی و وضعیت مخزن را بررسی کنید.',
      });
    }
  });

  // Mount core routers
  app.use('/api', commsRouter);
  app.use('/api', profileRouter);
  app.use('/api', approvalRouter);
  app.use('/api', externalApiRouter);
  app.use('/api', visitorRouter);
  app.use('/api', incidentRouter);
  app.use('/api', parkingRouter);
  app.use('/api', movementRouter);
  app.use('/api', patrolRouter);
  app.use('/api', keyRouter);
  app.use('/api', emergencyRouter);
  app.use('/api', commandCenterRouter);
  app.use('/api', workflowRouter);
  app.use('/api', apiRouter);

  // Unknown API route handler
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Custom error pages preview
  app.get('/_errors/:file', (req: Request, res: Response) => {
    const raw = String(req.params.file || '').replace(/\.html$/i, '');
    const code = parseErrorCode(raw);
    if (!code) return res.status(404).send('Error page not found');
    return res.status(200).type('text/html').send(
      renderStandaloneErrorHtml({ statusCode: code, requestedPath: req.originalUrl, defaultLang: 'fa' })
    );
  });

  app.get('/error/:code', (req: Request, res: Response) => {
    const code = parseErrorCode(String(req.params.code || ''));
    if (!code) return res.status(404).send('Error page not found');
    return res.status(code).type('text/html').send(
      renderStandaloneErrorHtml({ statusCode: code, requestedPath: req.originalUrl, defaultLang: 'fa' })
    );
  });

  // Error middleware
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Server Error]', err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  });

  // Initialize database & core services before listening
  try {
    await initDatabase();
  } catch (err) {
    console.warn('[Database] Falling back to local JSON store:', (err as any)?.message || err);
  }
  try {
    await initVisitorTables();
  } catch (err) {
    console.warn('[VAM] Init tables warning:', (err as any)?.message || err);
  }
  try {
    await initIncidentTables();
  } catch (err) {
    console.warn('[INC] Init tables warning:', (err as any)?.message || err);
  }
  try {
    await initParkingTables();
  } catch (err) {
    console.warn('[PRK] Init tables warning:', (err as any)?.message || err);
  }
  try {
    await initMovementTables();
  } catch (err) {
    console.warn('[MOV] Init tables warning:', (err as any)?.message || err);
  }
  try {
    await initPatrolTables();
  } catch (err) {
    console.warn('[PAT] Init tables warning:', (err as any)?.message || err);
  }
  try {
    await initKeyTables();
  } catch (err) {
    console.warn('[KEY] Init tables warning:', (err as any)?.message || err);
  }
  try {
    await initEmergencyTables();
    initCommandCenterStore();
  } catch (err) {
    console.warn('[EMG] Init tables warning:', (err as any)?.message || err);
  }
  try {
    await initWorkflowTables();
  } catch (err) {
    console.warn('[WF] Init tables warning:', (err as any)?.message || err);
  }
  try {
    await initServerTime();
  } catch {}
  try {
    initPanelSessionsService();
  } catch {}

  const server = http.createServer(app);

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use('/assets', (_req, res) => {
      res.status(404).type('text/plain').send('Asset not found');
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(projectRoot, 'dist');
    const resolvedDistRoot = path.resolve(distPath);
    const STATIC_GZIP_MIME: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.json': 'application/json; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
    };

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.headers.range || !/\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''))) {
        return next();
      }
      const reqPath = req.path === '/' ? '/index.html' : req.path;
      const ext = path.extname(reqPath).toLowerCase();
      const contentType = STATIC_GZIP_MIME[ext];
      if (!contentType) return next();
      const candidate = path.resolve(resolvedDistRoot, `.${reqPath}`);
      if (!candidate.startsWith(resolvedDistRoot + path.sep)) return next();
      fs.readFile(candidate, (err, data) => {
        if (err || data.length < GZIP_MIN_BYTES) return next();
        zlib.gzip(data, (gzErr, gzBuf) => {
          if (gzErr) return next();
          res.setHeader('Content-Type', contentType);
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.send(gzBuf);
        });
      });
    });

    app.use(express.static(distPath, { index: false }));
    app.use('/assets', (_req, res) => {
      res.status(404).type('text/plain').send('Asset not found');
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  initCommsIntegration();
  setupCommsWebSocket(server);

  server.on('error', (err: any) => {
    console.error('[Server Listen Error]', err?.message || err);
  });

  server.listen(PORT, HOST, () => {
    console.log(`[NEXORA v${APP_VERSION}] Running on http://${HOST}:${PORT}`);
    startBackupSchedulerDaemon();
    startAuditReportSchedulerDaemon();
    startLogRetentionDaemon();
    startApprovalJitExpiryDaemon();
  });
}

startServer();
