import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class GabTheme {
  static const gabonBlue = Color(0xFF0D47A1);
  static const gabonGreen = Color(0xFF2E7D32);
  static const gabonYellow = Color(0xFFF9A825);
  static const video = Color(0xFF1565C0);
  static const surface = Color(0xFFF5F7FA);
  static const card = Colors.white;

  static ThemeData light() {
    const scheme = ColorScheme.light(
      primary: gabonBlue,
      secondary: gabonGreen,
      tertiary: gabonYellow,
      surface: surface,
      onPrimary: Colors.white,
      onSurface: Color(0xFF1A1D21),
    );
    final base = ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: surface,
    );
    return base.copyWith(
      textTheme: GoogleFonts.interTextTheme(base.textTheme),
      appBarTheme: AppBarTheme(
        backgroundColor: gabonBlue,
        foregroundColor: Colors.white,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: GoogleFonts.inter(
          fontSize: 18,
          fontWeight: FontWeight.w600,
          color: Colors.white,
        ),
      ),
      cardTheme: CardThemeData(
        color: card,
        elevation: 1,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        margin: EdgeInsets.zero,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: Color(0xFFE0E4EA)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: Color(0xFFE0E4EA)),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: gabonGreen,
          foregroundColor: Colors.white,
          minimumSize: const Size.fromHeight(48),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        ),
      ),
      chipTheme: base.chipTheme.copyWith(
        side: const BorderSide(color: Color(0xFFE0E4EA)),
        selectedColor: gabonBlue.withValues(alpha: 0.12),
        checkmarkColor: gabonBlue,
      ),
    );
  }
}