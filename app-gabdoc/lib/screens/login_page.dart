import 'package:flutter/material.dart';

import '../api.dart';
import '../widgets/gabdoc_logo.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key, required this.api, required this.onOk});
  final GabApi api;
  final VoidCallback onOk;

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final email = TextEditingController(text: 'patient.demo@gabdoc.ga');
  final pass = TextEditingController(text: 'Demo1234!');
  var loading = false;
  String? err;

  Future<void> _go() async {
    setState(() { loading = true; err = null; });
    try {
      final r = await widget.api.login(email.text.trim(), pass.text);
      await widget.api.saveSession(r);
      widget.onOk();
    } catch (e) {
      setState(() => err = GabApi.messageFromError(e));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 32),
              const Center(child: GabDocLogo(height: 120)),
              const SizedBox(height: 16),
              Text(
                'Prenez rendez-vous avec un professionnel de santé au Gabon',
                textAlign: TextAlign.center,
                style: TextStyle(color: Colors.grey.shade700, height: 1.35),
              ),
              const SizedBox(height: 40),
              TextField(
                controller: email,
                decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
                keyboardType: TextInputType.emailAddress,
              ),
              const SizedBox(height: 12),
              TextField(
                controller: pass,
                decoration: const InputDecoration(labelText: 'Mot de passe', prefixIcon: Icon(Icons.lock_outline)),
                obscureText: true,
              ),
              if (err != null)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(err!, style: const TextStyle(color: Colors.red)),
                ),
              const SizedBox(height: 24),
              FilledButton(
                onPressed: loading ? null : _go,
                child: Text(loading ? 'Connexion…' : 'Se connecter'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}