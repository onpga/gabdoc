/// Fenêtre d’accès visio (alignée sur l’API : 5 min avant → fin + 2 min).
class VisioWindow {
  static const joinEarlyMs = 5 * 60 * 1000;
  static const graceMs = 2 * 60 * 1000;

  static bool isOpen(DateTime startsAt, DateTime endsAt, [DateTime? now]) {
    final t = (now ?? DateTime.now()).toUtc().millisecondsSinceEpoch;
    final start = startsAt.toUtc().millisecondsSinceEpoch - joinEarlyMs;
    final end = endsAt.toUtc().millisecondsSinceEpoch + graceMs;
    return t >= start && t <= end;
  }

  static String hint(DateTime startsAt, DateTime endsAt, [DateTime? now]) {
    if (isOpen(startsAt, endsAt, now)) return 'Visio ouverte — vous pouvez rejoindre';
    final t = (now ?? DateTime.now()).toUtc().millisecondsSinceEpoch;
  final start = startsAt.toUtc().millisecondsSinceEpoch - joinEarlyMs;
    if (t < start) return 'Visio disponible 5 min avant le créneau';
    return 'Créneau terminé';
  }
}