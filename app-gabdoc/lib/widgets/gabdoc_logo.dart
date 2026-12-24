import 'package:flutter/material.dart';

class GabDocLogo extends StatelessWidget {
  const GabDocLogo({super.key, this.height = 56});

  final double height;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Image.asset(
        'assets/gabdoc_logo.jpg',
        height: height,
        fit: BoxFit.contain,
        errorBuilder: (_, __, ___) => Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('Gab', style: TextStyle(fontSize: height * 0.45, fontWeight: FontWeight.bold, color: Theme.of(context).colorScheme.primary)),
            Text('Doc', style: TextStyle(fontSize: height * 0.45, fontWeight: FontWeight.bold, color: Theme.of(context).colorScheme.secondary)),
          ],
        ),
      ),
    );
  }
}