import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api.dart';
import '../widgets/bottom_primary_button.dart';

class BookingPage extends StatefulWidget {
  const BookingPage({
    super.key,
    required this.api,
    required this.practitionerId,
    required this.video,
    required this.onDone,
    required this.onBack,
  });

  final GabApi api;
  final String practitionerId;
  final bool video;
  final VoidCallback onDone;
  final VoidCallback onBack;

  @override
  State<BookingPage> createState() => _BookingPageState();
}

class _BookingPageState extends State<BookingPage> {
  Map<String, List<String>> byDay = {};
  String? selected;
  var busy = false;
  var loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final s = await widget.api.slots(widget.practitionerId);
    final list = (s['slots'] as List<dynamic>).cast<String>();
    final map = <String, List<String>>{};
    for (final iso in list.take(40)) {
      final local = DateTime.parse(iso).toLocal();
      final key = DateFormat('yyyy-MM-dd').format(local);
      map.putIfAbsent(key, () => []).add(iso);
    }
    setState(() {
      byDay = map;
      loading = false;
    });
  }

  Future<void> _confirm() async {
    if (selected == null) return;
    setState(() => busy = true);
    try {
      await widget.api.book(
        practitionerId: widget.practitionerId,
        startsAt: selected!,
        video: widget.video,
      );
      widget.onDone();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(GabApi.messageFromError(e))),
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  String _dayLabel(String key) {
    final d = DateTime.parse('${key}T12:00:00');
    return DateFormat('EEEE d MMMM', 'fr_FR').format(d);
  }

  String _timeLabel(String iso) => DateFormat('HH:mm').format(DateTime.parse(iso).toLocal());

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: BackButton(onPressed: widget.onBack),
        title: Text(widget.video ? 'Créneaux visio' : 'Créneaux cabinet'),
      ),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : SafeArea(
              bottom: false,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                children: [
                  for (final entry in byDay.entries) ...[
                    Padding(
                      padding: const EdgeInsets.only(top: 12, bottom: 8),
                      child: Text(_dayLabel(entry.key), style: Theme.of(context).textTheme.titleMedium),
                    ),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: entry.value.map((iso) {
                        final sel = iso == selected;
                        return FilterChip(
                          label: Text(_timeLabel(iso)),
                          selected: sel,
                          onSelected: (_) => setState(() => selected = iso),
                        );
                      }).toList(),
                    ),
                  ],
                  if (byDay.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('Aucun créneau disponible'))),
                ],
              ),
            ),
      bottomNavigationBar: BottomPrimaryButton(
        label: 'Confirmer le RDV',
        busy: busy,
        onPressed: selected == null ? null : _confirm,
      ),
    );
  }
}