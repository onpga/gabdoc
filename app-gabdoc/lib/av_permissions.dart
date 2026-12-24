import 'package:flutter/material.dart';
import 'package:permission_handler/permission_handler.dart';

class AvPermissions {
  /// Demande caméra + micro avec dialogue explicatif (popup Android ensuite).
  static Future<bool> ensure(BuildContext context) async {
    var cam = await Permission.camera.status;
    var mic = await Permission.microphone.status;
    if (cam.isGranted && mic.isGranted) return true;

    final go = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        title: const Text('Caméra et micro'),
        content: const Text(
          'GabDoc a besoin de votre caméra et de votre micro pour la téléconsultation. '
          'Appuyez sur Continuer puis sur Autoriser.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Annuler')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Continuer')),
        ],
      ),
    );
    if (go != true) return false;

    if (!cam.isGranted) cam = await Permission.camera.request();
    if (!mic.isGranted) mic = await Permission.microphone.request();

    return cam.isGranted && mic.isGranted;
  }

  static bool needsSettings(PermissionStatus s) =>
      s.isPermanentlyDenied || s.isRestricted;
}