import 'package:flutter/material.dart';

import '../theme.dart';

class PractitionerCard extends StatelessWidget {
  const PractitionerCard({
    super.key,
    required this.name,
    required this.specialty,
    required this.city,
    required this.acceptsVideo,
    this.subtitle,
    required this.onTap,
  });

  final String name;
  final String specialty;
  final String city;
  final bool acceptsVideo;
  final String? subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 28,
                backgroundColor: GabTheme.gabonBlue.withValues(alpha: 0.1),
                child: const Icon(Icons.person, color: GabTheme.gabonBlue, size: 32),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600, color: GabTheme.gabonBlue)),
                    const SizedBox(height: 4),
                    Text('$specialty · $city'),
                    if (subtitle != null) ...[
                      const SizedBox(height: 4),
                      Text(subtitle!, style: TextStyle(color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.6), fontSize: 13)),
                    ],
                  ],
                ),
              ),
              if (acceptsVideo)
                const Padding(
                  padding: EdgeInsets.only(top: 4),
                  child: Icon(Icons.videocam_rounded, color: GabTheme.video),
                ),
            ],
          ),
        ),
      ),
    );
  }
}