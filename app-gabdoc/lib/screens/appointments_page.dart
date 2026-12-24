import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api.dart';
import '../theme.dart';
class AppointmentsPage extends StatefulWidget {
  const AppointmentsPage({super.key, required this.api, required this.onVideo, this.onBack});
  final GabApi api;
  final VoidCallback? onBack;
  final void Function(String id) onVideo;

  @override
  State<AppointmentsPage> createState() => _AppointmentsPageState();
}

class _AppointmentsPageState extends State<AppointmentsPage> {
  List<dynamic> items = [];
  var loading = true;
  String? myRole;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => loading = true);
    try {
      final profile = await widget.api.userProfile();
      myRole = profile['role'];
      items = await widget.api.appointments();
    } catch (_) {
      items = [];
    }
    if (mounted) setState(() => loading = false);
  }

  bool _isVideo(Map<String, dynamic> a) =>
      (a['type'] as String? ?? '').toUpperCase() == 'VIDEO';

  String _fallbackTitle(Map<String, dynamic> a) {
    final p = a['patient'] as Map<String, dynamic>?;
    final pr = a['practitioner'] as Map<String, dynamic>?;
    final u = pr?['user'] as Map<String, dynamic>?;
    if (myRole == 'PRACTITIONER' && p?['fullName'] != null) {
      return p!['fullName'] as String;
    }
    if (u?['fullName'] != null) return u!['fullName'] as String;
    return p?['fullName'] as String? ?? 'Rendez-vous';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: widget.onBack != null,
        leading: widget.onBack != null ? BackButton(onPressed: widget.onBack) : null,
        title: const Text('Mes rendez-vous'),
        actions: [IconButton(onPressed: _load, icon: const Icon(Icons.refresh))],
      ),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : items.isEmpty
              ? const Center(child: Text('Aucun rendez-vous'))
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (_, i) {
                      final a = items[i] as Map<String, dynamic>;
                      final title = a['displayName'] as String? ?? _fallbackTitle(a);
                      final subtitle = a['displayLabel'] as String?;
                      final video = _isVideo(a);
                      final startsAt = DateTime.parse(a['startsAt'] as String);
                      final endsAt = DateTime.parse(a['endsAt'] as String);
                      final open = video && a['joinable'] == true;
                      final hint = video ? (a['joinMessage'] as String?) : null;
                      final when = DateFormat('EEE d MMM · HH:mm', 'fr_FR')
                          .format(startsAt.toLocal());

                      return Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(title,
                                  style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600)),
                              if (subtitle != null)
                                Text(subtitle, style: TextStyle(fontSize: 12, color: Colors.grey.shade600)),
                              const SizedBox(height: 4),
                              Text(when),
                              Text(video ? 'Téléconsultation' : 'Au cabinet',
                                  style: TextStyle(color: Colors.grey.shade700)),
                              if (video) ...[
                                const SizedBox(height: 8),
                                Text(hint!, style: TextStyle(fontSize: 13, color: open ? GabTheme.gabonGreen : Colors.grey.shade600)),
                                const SizedBox(height: 12),
                                FilledButton.icon(
                                  onPressed: open ? () => widget.onVideo(a['id'] as String) : null,
                                  icon: const Icon(Icons.video_call),
                                  label: const Text('Rejoindre la visio'),
                                  style: FilledButton.styleFrom(
                                    backgroundColor: open ? GabTheme.video : null,
                                    minimumSize: const Size.fromHeight(48),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
    );
  }
}