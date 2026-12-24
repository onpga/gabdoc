import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets/bottom_primary_button.dart';
import '../widgets/practitioner_avatar.dart';

class PractitionerDetailPage extends StatefulWidget {
  const PractitionerDetailPage({
    super.key,
    required this.api,
    required this.practitionerId,
    this.initialSlotIso,
    required this.onBack,
    required this.onBooked,
  });

  final GabApi api;
  final String practitionerId;
  final String? initialSlotIso;
  final VoidCallback onBack;
  final VoidCallback onBooked;

  @override
  State<PractitionerDetailPage> createState() => _PractitionerDetailPageState();
}

class _PractitionerDetailPageState extends State<PractitionerDetailPage> {
  Map<String, dynamic>? p;
  Map<String, List<String>> byDay = {};
  String? selected;
  var video = true;
  var loading = true;
  var booking = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final detail = await widget.api.practitioner(widget.practitionerId);
      final s = await widget.api.slots(widget.practitionerId);
      final list = (s['slots'] as List<dynamic>).cast<String>();
      final map = <String, List<String>>{};
      for (final iso in list.take(48)) {
        final local = DateTime.parse(iso).toLocal();
        final key = DateFormat('yyyy-MM-dd').format(local);
        map.putIfAbsent(key, () => []).add(iso);
      }
      final preset = widget.initialSlotIso;
      setState(() {
        p = detail;
        byDay = map;
        loading = false;
        if (preset != null && list.contains(preset)) {
          selected = preset;
        }
        final acceptsVideo = detail['acceptsVideo'] == true;
        final acceptsCabinet = detail['acceptsInPerson'] == true;
        if (acceptsVideo) {
          video = true;
        } else if (acceptsCabinet) {
          video = false;
        }
      });
    } catch (_) {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _confirm() async {
    if (selected == null) return;
    setState(() => booking = true);
    try {
      await widget.api.book(
        practitionerId: widget.practitionerId,
        startsAt: selected!,
        video: video,
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Rendez-vous confirmé')),
        );
        widget.onBooked();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(GabApi.messageFromError(e))),
        );
      }
    } finally {
      if (mounted) setState(() => booking = false);
    }
  }

  String _dayLabel(String key) {
    final d = DateTime.parse('${key}T12:00:00');
    return DateFormat('EEEE d MMMM', 'fr_FR').format(d);
  }

  String _timeLabel(String iso) => DateFormat('HH:mm').format(DateTime.parse(iso).toLocal());

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (p == null) {
      return Scaffold(
        appBar: AppBar(leading: BackButton(onPressed: widget.onBack)),
        body: const Center(child: Text('Praticien introuvable')),
      );
    }
    final u = p!['user'] as Map<String, dynamic>;
    final acceptsVideo = p!['acceptsVideo'] == true;
    final acceptsCabinet = p!['acceptsInPerson'] == true;

    return Scaffold(
      appBar: AppBar(
        leading: BackButton(onPressed: widget.onBack),
        title: Text(u['fullName'] as String),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 100),
        children: [
          Row(
            children: [
              PractitionerAvatar(
                name: u['fullName'] as String,
                photoUrl: p!['photoUrl'] as String?,
                size: 80,
                acceptsVideo: acceptsVideo,
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(p!['specialty'] as String, style: Theme.of(context).textTheme.titleLarge),
                    Text(p!['city'] as String),
                    if (acceptsVideo)
                      const Row(
                        children: [
                          Icon(Icons.videocam, size: 18, color: GabTheme.video),
                          SizedBox(width: 4),
                          Text('Téléconsultation'),
                        ],
                      ),
                  ],
                ),
              ),
            ],
          ),
          if (p!['address'] != null)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.place_outlined),
              title: Text(p!['address'] as String),
            ),
          if (p!['bio'] != null) Text(p!['bio'] as String),
          const SizedBox(height: 20),
          Text('Type de consultation', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              if (acceptsVideo)
                ChoiceChip(label: const Text('Visio'), selected: video, onSelected: (_) => setState(() => video = true)),
              if (acceptsCabinet)
                ChoiceChip(
                  label: const Text('Au cabinet'),
                  selected: !video,
                  onSelected: (_) => setState(() => video = false),
                ),
            ],
          ),
          const SizedBox(height: 24),
          Text('Choisir un créneau', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          if (byDay.isEmpty)
            const Text('Aucun créneau disponible pour le moment.')
          else
            for (final entry in byDay.entries) ...[
              Padding(
                padding: const EdgeInsets.only(top: 12, bottom: 8),
                child: Text(_dayLabel(entry.key), style: Theme.of(context).textTheme.titleSmall),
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
        ],
      ),
      bottomNavigationBar: BottomPrimaryButton(
        label: 'Confirmer le rendez-vous',
        busy: booking,
        onPressed: selected == null ? null : _confirm,
      ),
    );
  }
}