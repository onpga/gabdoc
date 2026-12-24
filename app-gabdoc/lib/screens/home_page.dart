import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets/gabdoc_logo.dart';

class HomePage extends StatefulWidget {
  const HomePage({
    super.key,
    required this.api,
    required this.onSearch,
  });

  final GabApi api;
  final void Function({
    required String q,
    required String city,
    required String specialty,
    required bool videoOnly,
  }) onSearch;

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final specialtyCtrl = TextEditingController();
  final cityCtrl = TextEditingController(text: 'Libreville');
  var videoOnly = false;
  List<String> cities = [];
  List<String> specialties = [];

  @override
  void initState() {
    super.initState();
    _loadFilters();
  }

  @override
  void dispose() {
    specialtyCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadFilters() async {
    try {
      final f = await widget.api.filters();
      setState(() {
        cities = (f['cities'] as List<dynamic>).cast<String>();
        specialties = (f['specialties'] as List<dynamic>).cast<String>();
      });
    } catch (_) {}
  }

  String? _exactSpecialty(String text) {
    final t = text.trim();
    if (t.isEmpty) return null;
    for (final s in specialties) {
      if (s.toLowerCase() == t.toLowerCase()) return s;
    }
    for (final s in specialties) {
      if (s.toLowerCase().contains(t.toLowerCase()) && t.length >= 3) return s;
    }
    return null;
  }

  void _search() {
    final raw = specialtyCtrl.text.trim();
    final spec = _exactSpecialty(raw);
    widget.onSearch(
      q: spec != null ? '' : raw,
      city: cityCtrl.text.trim(),
      specialty: spec ?? '',
      videoOnly: videoOnly,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('GabDoc'), automaticallyImplyLeading: false),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const GabDocLogo(height: 72),
          const SizedBox(height: 24),
          Text(
            'Rechercher un praticien',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            children: [
              ChoiceChip(
                label: const Text('Au cabinet'),
                selected: !videoOnly,
                onSelected: (_) => setState(() => videoOnly = false),
              ),
              ChoiceChip(
                avatar: Icon(Icons.videocam, size: 18, color: videoOnly ? GabTheme.video : null),
                label: const Text('Visio'),
                selected: videoOnly,
                onSelected: (_) => setState(() => videoOnly = true),
              ),
            ],
          ),
          const SizedBox(height: 16),
          if (specialties.isEmpty)
            TextField(
              controller: specialtyCtrl,
              decoration: const InputDecoration(
                labelText: 'Spécialité, médecin…',
                prefixIcon: Icon(Icons.search),
              ),
              textInputAction: TextInputAction.next,
              onSubmitted: (_) => _search(),
            )
          else
            Autocomplete<String>(
              optionsBuilder: (v) {
                final q = v.text.toLowerCase().trim();
                if (q.isEmpty) return specialties;
                return specialties.where((s) => s.toLowerCase().contains(q));
              },
              onSelected: (v) {
                specialtyCtrl.text = v;
                _search();
              },
              fieldViewBuilder: (_, controller, focusNode, onSubmit) {
                return TextField(
                  controller: specialtyCtrl,
                  focusNode: focusNode,
                  decoration: const InputDecoration(
                    labelText: 'Spécialité ou médecin',
                    prefixIcon: Icon(Icons.search),
                    hintText: 'Tapez pour l’autocomplétion',
                  ),
                  textInputAction: TextInputAction.next,
                  onSubmitted: (_) => _search(),
                );
              },
            ),
          const SizedBox(height: 12),
          Autocomplete<String>(
            initialValue: TextEditingValue(text: cityCtrl.text),
            optionsBuilder: (v) {
              final q = v.text.toLowerCase();
              if (q.isEmpty) return cities;
              return cities.where((c) => c.toLowerCase().contains(q));
            },
            onSelected: (v) => cityCtrl.text = v,
            fieldViewBuilder: (_, controller, focusNode, onSubmit) {
              if (controller.text.isEmpty && cityCtrl.text.isNotEmpty) {
                controller.text = cityCtrl.text;
              }
              return TextField(
                controller: controller,
                focusNode: focusNode,
                onChanged: (v) => cityCtrl.text = v,
                decoration: const InputDecoration(
                  labelText: 'Ville',
                  prefixIcon: Icon(Icons.location_on_outlined),
                ),
                onSubmitted: (_) => _search(),
              );
            },
          ),
          if (specialties.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text('Spécialités', style: Theme.of(context).textTheme.labelLarge),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: specialties.take(8).map((s) {
                return ActionChip(
                  label: Text(s, style: const TextStyle(fontSize: 12)),
                  onPressed: () {
                    specialtyCtrl.text = s;
                    _search();
                  },
                );
              }).toList(),
            ),
          ],
          const SizedBox(height: 24),
          FilledButton.icon(
            onPressed: _search,
            icon: const Icon(Icons.arrow_forward),
            label: const Text('Rechercher'),
          ),
        ],
      ),
    );
  }
}