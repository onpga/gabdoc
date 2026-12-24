import 'package:flutter/material.dart';

import '../api.dart';
import '../widgets/practitioner_result_card.dart';

class SearchResultsPage extends StatefulWidget {
  const SearchResultsPage({
    super.key,
    required this.api,
    required this.initialQ,
    required this.initialCity,
    required this.initialSpecialty,
    required this.videoOnly,
    required this.onBack,
    required this.onPractitioner,
    this.onPractitionerSlot,
  });

  final GabApi api;
  final String initialQ;
  final String initialCity;
  final String initialSpecialty;
  final bool videoOnly;
  final VoidCallback onBack;
  final void Function(String id) onPractitioner;
  final void Function(String id, String slotIso)? onPractitionerSlot;

  @override
  State<SearchResultsPage> createState() => _SearchResultsPageState();
}

class _SearchResultsPageState extends State<SearchResultsPage> {
  List<dynamic> items = [];
  var loading = true;
  String? err;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      err = null;
    });
    try {
      items = await widget.api.practitioners(
        q: widget.initialQ,
        city: widget.initialCity,
        specialty: widget.initialSpecialty.isNotEmpty ? widget.initialSpecialty : null,
        videoOnly: widget.videoOnly,
      );
    } catch (e) {
      items = [];
      err = GabApi.messageFromError(e);
    }
    if (mounted) setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) {
    final bits = <String>[];
    if (widget.initialSpecialty.isNotEmpty) bits.add(widget.initialSpecialty);
    if (widget.initialQ.isNotEmpty) bits.add(widget.initialQ);
    final title = widget.initialCity.isNotEmpty
        ? '${bits.isEmpty ? 'Praticiens' : bits.join(' · ')} — ${widget.initialCity}'
        : (bits.isEmpty ? 'Résultats' : bits.join(' · '));

    return Scaffold(
      appBar: AppBar(
        leading: BackButton(onPressed: widget.onBack),
        title: Text(title, maxLines: 2, style: const TextStyle(fontSize: 16)),
      ),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: items.isEmpty
                  ? ListView(
                      children: [
                        const SizedBox(height: 48),
                        Center(
                          child: Text(
                            err ?? 'Aucun praticien trouvé.\nEssayez une autre ville ou spécialité.',
                            textAlign: TextAlign.center,
                          ),
                        ),
                      ],
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: items.length + 1,
                      separatorBuilder: (_, __) => const SizedBox(height: 14),
                      itemBuilder: (_, i) {
                        if (i == 0) {
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Text('${items.length} résultat${items.length > 1 ? 's' : ''}'),
                          );
                        }
                        final p = items[i - 1] as Map<String, dynamic>;
                        final id = p['id'] as String;
                        return PractitionerResultCard(
                          api: widget.api,
                          data: p,
                          onProfile: () => widget.onPractitioner(id),
                          onSlotTap: (iso) {
                            if (widget.onPractitionerSlot != null) {
                              widget.onPractitionerSlot!(id, iso);
                            } else {
                              widget.onPractitioner(id);
                            }
                          },
                        );
                      },
                    ),
            ),
    );
  }
}