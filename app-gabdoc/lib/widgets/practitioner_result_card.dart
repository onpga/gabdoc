import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api.dart';
import '../theme.dart';
import 'practitioner_avatar.dart';
import 'slot_day_strip.dart';

/// Carte résultat recherche : profil + mini-calendrier (Doctolib / DabaDoc).
class PractitionerResultCard extends StatefulWidget {
  const PractitionerResultCard({
    super.key,
    required this.api,
    required this.data,
    required this.onProfile,
    this.onSlotTap,
  });

  final GabApi api;
  final Map<String, dynamic> data;
  final VoidCallback onProfile;
  final void Function(String startsAtIso)? onSlotTap;

  @override
  State<PractitionerResultCard> createState() => _PractitionerResultCardState();
}

class _PractitionerResultCardState extends State<PractitionerResultCard> {
  List<String> slots = [];
  var loadingSlots = true;

  @override
  void initState() {
    super.initState();
    _loadSlots();
  }

  Future<void> _loadSlots() async {
    try {
      final s = await widget.api.slots(widget.data['id'] as String);
      final list = (s['slots'] as List<dynamic>).cast<String>();
      if (mounted) {
        setState(() {
          slots = list;
          loadingSlots = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => loadingSlots = false);
    }
  }

  String? get _nextSlotBanner {
    if (slots.isEmpty) return null;
    final d = DateTime.parse(slots.first).toLocal();
    return DateFormat("Prochain RDV : EEEE d MMMM", 'fr_FR').format(d);
  }

  @override
  Widget build(BuildContext context) {
    final u = widget.data['user'] as Map<String, dynamic>;
    final name = u['fullName'] as String;
    final specialty = widget.data['specialty'] as String;
    final city = widget.data['city'] as String;
    final address = widget.data['address'] as String?;
    final acceptsVideo = widget.data['acceptsVideo'] == true;
    final photoUrl = widget.data['photoUrl'] as String?;

    return Card(
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                PractitionerAvatar(
                  name: name,
                  photoUrl: photoUrl,
                  acceptsVideo: acceptsVideo,
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name,
                        style: Theme.of(context).textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.w700,
                              color: GabTheme.gabonBlue,
                            ),
                      ),
                      const SizedBox(height: 4),
                      Text(specialty, style: TextStyle(color: Colors.grey.shade800)),
                      const SizedBox(height: 6),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(Icons.place_outlined, size: 16, color: Colors.grey.shade600),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              address != null && address.isNotEmpty ? address : city,
                              style: TextStyle(fontSize: 13, color: Colors.grey.shade700),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          Icon(Icons.payments_outlined, size: 16, color: Colors.grey.shade600),
                          const SizedBox(width: 4),
                          Text(
                            'Consultation ${acceptsVideo ? 'cabinet & visio' : 'au cabinet'}',
                            style: TextStyle(fontSize: 12, color: Colors.grey.shade600),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 14),
              child: Divider(height: 1),
            ),
            if (loadingSlots)
              const Padding(
                padding: EdgeInsets.all(12),
                child: Center(child: SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2))),
              )
            else ...[
              if (_nextSlotBanner != null)
                Material(
                  color: GabTheme.gabonGreen,
                  borderRadius: BorderRadius.circular(8),
                  child: InkWell(
                    onTap: widget.onProfile,
                    borderRadius: BorderRadius.circular(8),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              _nextSlotBanner!,
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 13),
                            ),
                          ),
                          const Icon(Icons.arrow_forward, color: Colors.white, size: 18),
                        ],
                      ),
                    ),
                  ),
                ),
              if (_nextSlotBanner != null) const SizedBox(height: 12),
              SlotDayStrip(
                slotsIso: slots,
                onSlotTap: widget.onSlotTap ?? (_) => widget.onProfile(),
              ),
            ],
            const SizedBox(height: 12),
            OutlinedButton(
              onPressed: widget.onProfile,
              style: OutlinedButton.styleFrom(
                foregroundColor: GabTheme.gabonBlue,
                side: const BorderSide(color: GabTheme.gabonBlue),
                padding: const EdgeInsets.symmetric(vertical: 12),
              ),
              child: const Text('Voir le profil'),
            ),
          ],
        ),
      ),
    );
  }
}