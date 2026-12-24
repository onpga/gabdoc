import 'package:flutter/material.dart';

import '../api.dart';

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key, required this.api, required this.onLogout});

  final GabApi api;
  final VoidCallback onLogout;

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  Map<String, String?> profile = {};
  var loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    profile = await widget.api.userProfile();
    if (mounted) setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mon profil'), automaticallyImplyLeading: false),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(20),
              children: [
                CircleAvatar(
                  radius: 40,
                  child: Text(
                    (profile['name'] ?? '?').substring(0, 1).toUpperCase(),
                    style: const TextStyle(fontSize: 28),
                  ),
                ),
                const SizedBox(height: 16),
                Text(profile['name'] ?? '', style: Theme.of(context).textTheme.titleLarge),
                Text(profile['email'] ?? '', style: TextStyle(color: Colors.grey.shade700)),
                if (profile['role'] != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Chip(label: Text(profile['role']!)),
                  ),
                const SizedBox(height: 24),
                ListTile(
                  leading: const Icon(Icons.folder_outlined),
                  title: const Text('Mes documents'),
                  subtitle: const Text('Ordonnances, comptes rendus — bientôt'),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const _DocumentsPlaceholder()),
                  ),
                ),
                const Divider(height: 32),
                ListTile(
                  leading: const Icon(Icons.logout, color: Colors.red),
                  title: const Text('Déconnexion'),
                  onTap: widget.onLogout,
                ),
              ],
            ),
    );
  }
}

class _DocumentsPlaceholder extends StatelessWidget {
  const _DocumentsPlaceholder();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mes documents')),
      body: const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'Vos documents médicaux seront disponibles dans une prochaine version.',
            textAlign: TextAlign.center,
          ),
        ),
      ),
    );
  }
}