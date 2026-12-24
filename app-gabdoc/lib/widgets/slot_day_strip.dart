import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../theme.dart';

/// Bandeau 3 jours + créneaux (style DabaDoc / Doctolib), adapté mobile.
class SlotDayStrip extends StatefulWidget {
  const SlotDayStrip({
    super.key,
    required this.slotsIso,
    this.daysVisible = 3,
    this.maxSlotsPerDay = 4,
    this.onSlotTap,
  });

  final List<String> slotsIso;
  final int daysVisible;
  final int maxSlotsPerDay;
  final void Function(String startsAtIso)? onSlotTap;

  @override
  State<SlotDayStrip> createState() => _SlotDayStripState();
}

class _SlotDayStripState extends State<SlotDayStrip> {
  var _page = 0;

  Map<String, List<String>> get _byDay {
    final map = <String, List<String>>{};
    for (final iso in widget.slotsIso) {
      final local = DateTime.parse(iso).toLocal();
      final key = DateFormat('yyyy-MM-dd').format(local);
      map.putIfAbsent(key, () => []).add(iso);
    }
    for (final list in map.values) {
      list.sort();
    }
    final keys = map.keys.toList()..sort();
    return {for (final k in keys) k: map[k]!};
  }

  List<String> get _orderedDays => _byDay.keys.toList();

  bool get _canBack => _page > 0;

  bool get _canForward {
    final days = _orderedDays;
    return days.length > widget.daysVisible && _page + widget.daysVisible < days.length;
  }

  @override
  Widget build(BuildContext context) {
    final days = _orderedDays;
    if (days.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            Icon(Icons.event_busy, size: 20, color: Colors.grey.shade500),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Pas de créneau en ligne pour l’instant.',
                style: TextStyle(color: Colors.grey.shade600, fontSize: 13),
              ),
            ),
          ],
        ),
      );
    }

    final slice = days.skip(_page).take(widget.daysVisible).toList();
    while (slice.length < widget.daysVisible) {
      slice.add('');
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            IconButton(
              visualDensity: VisualDensity.compact,
              onPressed: _canBack ? () => setState(() => _page--) : null,
              icon: const Icon(Icons.chevron_left),
              color: GabTheme.gabonBlue,
            ),
            Expanded(
              child: Row(
                children: [
                  for (final key in slice) ...[
                    Expanded(child: key.isEmpty ? const SizedBox() : _DayHeader(dayKey: key)),
                  ],
                ],
              ),
            ),
            IconButton(
              visualDensity: VisualDensity.compact,
              onPressed: _canForward ? () => setState(() => _page++) : null,
              icon: const Icon(Icons.chevron_right),
              color: GabTheme.gabonBlue,
            ),
          ],
        ),
        const SizedBox(height: 8),
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(width: 40),
              for (final key in slice) ...[
                Expanded(
                  child: key.isEmpty
                      ? const SizedBox()
                      : _DaySlots(
                          slots: _byDay[key]!,
                          max: widget.maxSlotsPerDay,
                          onTap: widget.onSlotTap,
                        ),
                ),
              ],
              const SizedBox(width: 40),
            ],
          ),
        ),
      ],
    );
  }
}

class _DayHeader extends StatelessWidget {
  const _DayHeader({required this.dayKey});

  final String dayKey;

  @override
  Widget build(BuildContext context) {
    final d = DateTime.parse('${dayKey}T12:00:00');
    return Column(
      children: [
        Text(
          DateFormat('EEE', 'fr_FR').format(d),
          style: const TextStyle(fontWeight: FontWeight.w600, color: GabTheme.gabonBlue, fontSize: 12),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        Text(
          DateFormat('d MMM', 'fr_FR').format(d),
          style: TextStyle(fontSize: 11, color: Colors.grey.shade600),
        ),
        const SizedBox(height: 6),
        Divider(height: 1, color: Colors.grey.shade300),
      ],
    );
  }
}

class _DaySlots extends StatelessWidget {
  const _DaySlots({required this.slots, required this.max, this.onTap});

  final List<String> slots;
  final int max;
  final void Function(String iso)? onTap;

  @override
  Widget build(BuildContext context) {
    final shown = slots.take(max).toList();
    final more = slots.length > max;

    return Column(
      children: [
        for (final iso in shown) ...[
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: SizedBox(
              width: double.infinity,
              child: _SlotButton(iso: iso, onTap: onTap),
            ),
          ),
        ],
        if (more)
          Text('plus…', style: TextStyle(fontSize: 12, color: Colors.grey.shade600)),
        if (shown.isEmpty)
          ...List.generate(3, (_) => Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Container(height: 32, decoration: BoxDecoration(
                  color: Colors.grey.shade200,
                  borderRadius: BorderRadius.circular(6),
                )),
              )),
      ],
    );
  }
}

class _SlotButton extends StatelessWidget {
  const _SlotButton({required this.iso, this.onTap});

  final String iso;
  final void Function(String iso)? onTap;

  @override
  Widget build(BuildContext context) {
    final label = DateFormat('HH:mm').format(DateTime.parse(iso).toLocal());
    return Material(
      color: GabTheme.gabonGreen.withValues(alpha: 0.12),
      borderRadius: BorderRadius.circular(8),
      child: InkWell(
        onTap: onTap == null ? null : () => onTap!(iso),
        borderRadius: BorderRadius.circular(8),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 8),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: GabTheme.gabonGreen.withValues(alpha: 0.35)),
          ),
          child: Text(
            label,
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: GabTheme.gabonGreen,
              fontSize: 13,
            ),
          ),
        ),
      ),
    );
  }
}