import 'package:flutter/material.dart';

import '../theme.dart';

/// Photo praticien : URL API, puis repli visuel pro (initiales).
class PractitionerAvatar extends StatelessWidget {
  const PractitionerAvatar({
    super.key,
    required this.name,
    this.photoUrl,
    this.size = 72,
    this.acceptsVideo = false,
  });

  final String name;
  final String? photoUrl;
  final double size;
  final bool acceptsVideo;

  String get _initials {
    final parts = name.replaceAll('Dr.', '').trim().split(RegExp(r'\s+'));
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final radius = size / 2;
    Widget face;
    final url = photoUrl?.trim();
    if (url != null && url.isNotEmpty) {
      face = ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Image.network(
          url,
          width: size,
          height: size,
          fit: BoxFit.cover,
          errorBuilder: (_, __, ___) => _fallback(radius),
        ),
      );
    } else {
      face = _fallback(radius);
    }

    return Stack(
      clipBehavior: Clip.none,
      children: [
        face,
        if (acceptsVideo)
          Positioned(
            right: -2,
            bottom: -2,
            child: Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(8),
                boxShadow: [
                  BoxShadow(color: Colors.black.withValues(alpha: 0.08), blurRadius: 4),
                ],
              ),
              child: const Icon(Icons.videocam_rounded, size: 18, color: GabTheme.video),
            ),
          ),
      ],
    );
  }

  Widget _fallback(double radius) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            GabTheme.gabonBlue.withValues(alpha: 0.85),
            GabTheme.gabonBlue.withValues(alpha: 0.55),
          ],
        ),
      ),
      alignment: Alignment.center,
      child: Text(
        _initials,
        style: TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.w600,
          fontSize: size * 0.32,
        ),
      ),
    );
  }
}