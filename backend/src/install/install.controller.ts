import {
  Controller,
  Get,
  NotFoundException,
  Redirect,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Req } from '@nestjs/common';
import { createReadStream, existsSync, readFileSync } from 'fs';
import { join } from 'path';

const APP_ROOT = join(__dirname, '..', '..', '..');
const PUBLIC = join(APP_ROOT, 'public');
const RELEASES = join(APP_ROOT, 'releases');
const APK = join(RELEASES, 'gabdoc.apk');
const VERSION_FILE = join(RELEASES, 'version.json');

function readVersionMeta() {
  const fallback = { version_name: '0.2.0', version_code: 2 };
  if (!existsSync(VERSION_FILE)) {
    return { ...fallback, apk_ready: existsSync(APK) };
  }
  try {
    const raw = JSON.parse(readFileSync(VERSION_FILE, 'utf8')) as {
      version_name?: string;
      version_code?: number;
    };
    return {
      version_name: raw.version_name ?? fallback.version_name,
      version_code: raw.version_code ?? fallback.version_code,
      apk_ready: existsSync(APK),
    };
  } catch {
    return { ...fallback, apk_ready: existsSync(APK) };
  }
}

@Controller()
export class InstallController {
  @Get()
  @Redirect('/app', 302)
  root() {
    return;
  }

  @Get('gabdoc_logo.jpg')
  logo(@Res() res: Response) {
    const file = join(PUBLIC, 'gabdoc_logo.jpg');
    if (!existsSync(file)) throw new NotFoundException();
    res.sendFile(file);
  }

  @Get(['install', 'i'])
  installPage(@Res() res: Response) {
    const file = join(PUBLIC, 'install.html');
    if (!existsSync(file)) throw new NotFoundException();
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
    });
    res.sendFile(file);
  }

  private webAsset(name: string, contentType: string, res: Response) {
    const file = join(PUBLIC, 'web', name);
    if (!existsSync(file)) throw new NotFoundException();
    res.set({
      'Content-Type': contentType,
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
    });
    res.sendFile(file);
  }

  /** Portail web GabDoc (SPA). */
  @Get(['app', 'web'])
  webAppPage(@Res() res: Response) {
    const file = join(PUBLIC, 'web', 'index.html');
    if (!existsSync(file)) throw new NotFoundException();
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
    });
    res.sendFile(file);
  }

  @Get([
    'app/gabdoc.css', 'app/practice.css', 'app/room.css',
    'app/gabdoc.js', 'app/catalog.js', 'app/practice.js', 'app/room.js',
    'app/consultation.svg',
  ])
  webFiles(@Req() req: Request, @Res() res: Response) {
    const file = req.path.split('/').pop()!;
    const type = file.endsWith('.css') ? 'text/css'
      : file.endsWith('.svg') ? 'image/svg+xml' : 'application/javascript';
    this.webAsset(file, `${type}; charset=utf-8`, res);
  }

  /** Même SPA : le JS ouvre l’espace selon le rôle. */
  @Get(['pro', 'pro-visio', 'visio'])
  proVisioPage(@Res() res: Response) {
    const file = join(PUBLIC, 'web', 'index.html');
    if (!existsSync(file)) throw new NotFoundException();
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    });
    res.sendFile(file);
  }

  @Get('apk')
  downloadApk(@Res({ passthrough: true }) res: Response) {
    if (!existsSync(APK)) {
      throw new NotFoundException(
        'APK pas encore publié. Générer mobile-android puis copier vers backend/releases/gabdoc.apk',
      );
    }
    res.set({
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': 'attachment; filename="gabdoc.apk"',
    });
    return new StreamableFile(createReadStream(APK));
  }

  @Get('releases/version.json')
  version() {
    return readVersionMeta();
  }
}