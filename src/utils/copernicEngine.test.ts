import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPersonalizedSystemPrompt,
  cleanGpuRendererName,
  computeOrbDynamics,
  DEFAULT_PREFERENCES,
  detectWakeWord,
  evaluateTelemetryAlerts,
  extractMemorySummary,
  normalizeTextForSpeech,
  parseAgentFile,
  routePromptToAgent,
} from './copernicEngine';
import {
  buildNeuralTtsStylePrompt,
  convertWordToRegexPattern,
  DEFAULT_PHONETIC_DATABASE,
  prepareSpeechText,
  selectVoiceWithAccent,
} from './phoneticPronunciation';

test('parseAgentFile parses YAML frontmatter markdown agent cleanly', () => {
  const md = `---
name: opencode-architect
description: Developpement et refactoring OpenCode
model: opencode/claude-3.7-sonnet
provider: opencode
tools:
  - opencode_cli_run
  - run_tests
priority: 85
system_prompt: |
  Ligne 1
  Ligne 2
---
Body text`;
  const agent = parseAgentFile('opencode-architect.md', md);
  assert.equal(agent.id, 'opencode-architect');
  assert.equal(agent.format, 'md');
  assert.equal(agent.provider, 'opencode');
  assert.equal(agent.priority, 85);
  assert.deepEqual(agent.tools, ['opencode_cli_run', 'run_tests']);
  assert.equal(agent.system_prompt, 'Ligne 1\nLigne 2');
});

test('parseAgentFile parses JSON agent cleanly', () => {
  const json = JSON.stringify({
    name: 'media-controller',
    description: 'Controle audio et luminosite',
    model: 'anthropic/claude-3.5-sonnet',
    provider: 'openrouter',
    priority: 75,
    tools: ['set_volume'],
    system_prompt: 'Pilote audio.',
  });
  const agent = parseAgentFile('media-controller.json', json);
  assert.equal(agent.format, 'json');
  assert.equal(agent.provider, 'openrouter');
  assert.deepEqual(agent.tools, ['set_volume']);
});

test('routePromptToAgent picks specialized agent and honors manual lock', () => {
  const core = parseAgentFile(
    'orchestrator-core.md',
    '---\nname: core\ndescription: general\npriority: 100\n---\n',
  );
  const sys = parseAgentFile(
    'system-admin.md',
    '---\nname: system-admin\ndescription: powershell et processus windows\npriority: 90\n---\n',
  );
  const code = parseAgentFile(
    'opencode-architect.md',
    '---\nname: opencode-architect\ndescription: refactor typescript\npriority: 85\n---\n',
  );
  const list = [core, sys, code];

  assert.equal(routePromptToAgent('Lance un script powershell sur les processus', list)?.id, 'system-admin');
  assert.equal(routePromptToAgent('Refactor ce bug typescript avec opencode', list)?.id, 'opencode-architect');
  assert.equal(routePromptToAgent('Refactor ce bug typescript', list, 'orchestrator-core')?.id, 'orchestrator-core');
});

test('detectWakeWord matches Copernic across casing and punctuation', () => {
  assert.equal(detectWakeWord('Hey Copernic, quelle est la température CPU ?'), true);
  assert.equal(detectWakeWord('Ouvre le dossier documents'), false);
});

test('computeOrbDynamics keeps speaking smooth and calm while thinking accelerates', () => {
  const idle = computeOrbDynamics('idle', 0);
  const thinking = computeOrbDynamics('thinking', 0);
  const speaking = computeOrbDynamics('speaking', 0.8);
  assert.ok(thinking.waveSpeed > idle.waveSpeed);
  assert.ok(speaking.waveAmplitude > idle.waveAmplitude);
  assert.ok(speaking.waveSpeed <= 1.35, 'speaking waveSpeed should stay smooth and unhurried');
});

test('buildPersonalizedSystemPrompt injects userTitle, language, memories, skills, MCPs, and telemetry rule', () => {
  const mem = extractMemorySummary(
    'chatgpt.json',
    JSON.stringify([{ role: 'user', content: 'Je développe sous Windows avec Python et TypeScript.' }]),
  );
  assert.equal(mem.sourceName, 'chatgpt.json');
  assert.ok(mem.summary.includes('Python'));

  const prompt = buildPersonalizedSystemPrompt(
    'Base system.',
    { userTitle: 'Commandant', language: 'en-US' },
    [mem],
    [{ id: 's1', name: 'Audit Secu', description: 'Sec', trigger: 'secu', instructions: 'Verifier permissions.', enabled: true }],
    [{ id: 'm1', name: 'GitHub MCP', transport: 'stdio', endpoint: 'npx @modelcontextprotocol/server-github', enabled: true }],
  );
  assert.ok(prompt.includes('Commandant'));
  assert.ok(prompt.includes('anglais'));
  assert.ok(prompt.includes('Python'));
  assert.ok(prompt.includes('Audit Secu'));
  assert.ok(prompt.includes('GitHub MCP'));
  assert.ok(prompt.includes('Règle absolue'));
  assert.equal(prompt.includes('Alertes matérielles critiques'), false);

  const alertPrompt = buildPersonalizedSystemPrompt('Base.', { userTitle: 'Patron' }, [], [], [], ['CPU critique à 97%']);
  assert.equal(alertPrompt.includes('CPU critique à 97%'), false);
});

test('normalizeTextForSpeech converts English tech terms and irregular non-literal words for French & English TTS', () => {
  const frTech = normalizeTextForSpeech(
    'Lance **OpenCode** sur `GitHub` via Bluetooth, WebRTC et setup.ps1 (100%).',
    'fr-FR',
  );
  assert.ok(frTech.includes('Opène Code'));
  assert.ok(frTech.includes('Guite-heub'));
  assert.ok(frTech.includes('Bloutouf'));
  assert.ok(frTech.includes('Ouèb R-T-C'));
  assert.ok(frTech.includes('sète-eup point pé-èsse-un'));
  assert.ok(frTech.includes('100 pour cent'));
  assert.equal(frTech.includes('**'), false);

  const frIrregular = normalizeTextForSpeech(
    "En août, un paon et une femme coupent un oignon avant l'orchestre et le chaos.",
    'fr-FR',
  );
  assert.ok(frIrregular.includes('oût'));
  assert.ok(frIrregular.includes('pan'));
  assert.ok(frIrregular.includes('fame'));
  assert.ok(frIrregular.includes('ognon'));
  assert.ok(frIrregular.includes('orkestre'));
  assert.ok(frIrregular.includes('kao'));

  const enIrregular = normalizeTextForSpeech(
    'OpenCode uses WebRTC and kubectl via SQL.',
    'en-US',
  );
  assert.ok(enIrregular.includes('Open Code'));
  assert.ok(enIrregular.includes('Web R-T-C'));
  assert.ok(enIrregular.includes('Kube C-T-L'));
  assert.ok(enIrregular.includes('S-Q-L'));
});

test('phoneticPronunciation handles English accent in French, neural prompts, and voice selection', () => {
  const neuralFr = prepareSpeechText('Température à 42°C, mémoire 16Go et batterie 90%.', 'fr-FR', {
    forNeuralEnglishAccent: true,
  });
  assert.ok(neuralFr.includes('42 degrés Celsius'));
  assert.ok(neuralFr.includes('16 gigaoctets'));
  assert.ok(neuralFr.includes('90 pour cent'));
  assert.ok(neuralFr.includes('Température'), 'keeps genuine French orthography for neural English accent');

  const styleEnglishAccent = buildNeuralTtsStylePrompt('fr-FR', 'english');
  assert.ok(/British English/i.test(styleEnglishAccent));
  assert.ok(/French/i.test(styleEnglishAccent));

  const styleNative = buildNeuralTtsStylePrompt('fr-FR', 'native');
  assert.ok(/natural French/i.test(styleNative));

  const fakeVoices = [
    { name: 'Microsoft Hortense Desktop', lang: 'fr-FR' },
    { name: 'Microsoft Paul Desktop', lang: 'fr-FR' },
    { name: 'Microsoft George Online', lang: 'en-GB' },
  ] as SpeechSynthesisVoice[];

  assert.equal(selectVoiceWithAccent(fakeVoices, 'fr-FR', 'english')?.name, 'Microsoft George Online');
  assert.equal(selectVoiceWithAccent(fakeVoices, 'fr-FR', 'native')?.name, 'Microsoft Paul Desktop');
});

test('evaluateTelemetryAlerts stays silent on normal telemetry and fires only on critical metrics', () => {
  assert.deepEqual(
    evaluateTelemetryAlerts(
      { cpu: { percent: 28, temp_c: 54 }, ram: { percent: 45 }, battery: { percent: 76, plugged: false } },
      null,
    ),
    [],
  );

  const critical = evaluateTelemetryAlerts(
    {
      cpu: { percent: 96, temp_c: 88 },
      ram: { percent: 94 },
      disks: [{ mount: 'C:\\', percent: 95 }],
    },
    { percent: 12, plugged: false },
  );
  assert.equal(critical.length, 5);
  assert.ok(critical[0].includes('CPU critique'));
});

test('DEFAULT_PREFERENCES removes Welcome Sir, uses Charon English accent, voiceEnabled, and showTelemetry', () => {
  assert.equal(DEFAULT_PREFERENCES.wakeGreeting, '');
  assert.equal(DEFAULT_PREFERENCES.voiceEnabled, true);
  assert.equal(DEFAULT_PREFERENCES.voiceMode, 'always_audio');
  assert.equal(DEFAULT_PREFERENCES.showTelemetry, true);
  assert.equal(DEFAULT_PREFERENCES.prebuiltVoice, 'Charon');
  assert.equal(DEFAULT_PREFERENCES.accentMode, 'english');
  assert.ok(DEFAULT_PREFERENCES.voiceRate <= 0.92);
  assert.ok(DEFAULT_PREFERENCES.voicePitch <= 0.9);
});

test('buildPersonalizedSystemPrompt injects web search and recent conversation context when provided', () => {
  const prompt = buildPersonalizedSystemPrompt(
    'Base.',
    { userTitle: 'Patron' },
    [],
    [],
    [],
    [],
    {
      webSearchContext: '[1] Copernic Docs (https://example.com) — Documentation',
      recentConversationContext: 'Patron: Bonjour\nCopernic: Bonjour Patron',
    },
  );
  assert.ok(prompt.includes('https://example.com'));
  assert.ok(prompt.includes('Mémoire récente'));
});

test('cleanGpuRendererName extracts real GPU model from ANGLE strings', () => {
  assert.equal(
    cleanGpuRendererName('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)'),
    'NVIDIA GeForce RTX 4070 (0x00002786)',
  );
  assert.equal(cleanGpuRendererName('Apple M2 Pro'), 'Apple M2 Pro');
});

test('DEFAULT_PHONETIC_DATABASE provides structured IPA lexicon and custom overrides', () => {
  assert.ok(DEFAULT_PHONETIC_DATABASE.length >= 100);
  const oignon = DEFAULT_PHONETIC_DATABASE.find((entry) => entry.id === 'fr-oignon');
  assert.ok(oignon);
  assert.equal(oignon.phoneticFr, 'ognon');
  assert.ok(oignon.ipa.includes('ɔ.ɲɔ̃'));

  // Structural symbols: hours, versions, emails
  const structuralFr = prepareSpeechText('Réunion à 14:30 pour Copernic v2.4.1 via admin@copernic.fr.', 'fr-FR');
  assert.ok(structuralFr.includes('14 heures 30'));
  assert.ok(structuralFr.includes('version 2 point 4 point 1'));
  assert.ok(structuralFr.includes('admin arobase Ko-pèr-nik point fr'));

  // Neural English accent keeps normal French orthography while fixing critical traps & tech terms
  const neuralFr = prepareSpeechText(
    "Aujourd'hui un oignon, un chaos et OpenCode v2.1 fonctionnent bien.",
    'fr-FR',
    { forNeuralEnglishAccent: true },
  );
  assert.ok(neuralFr.includes('ognon'));
  assert.ok(neuralFr.includes('kao'));
  assert.ok(neuralFr.includes('Opène Code'));
  assert.ok(neuralFr.includes('version 2 point 1'));
  assert.ok(neuralFr.includes("Aujourd'hui"));

  // English browser voice reading French offline gets phoneticEn mapping
  const offlineEnVoice = prepareSpeechText("Aujourd'hui monsieur vérifie l'oignon.", 'fr-FR', {
    forEnglishVoiceReadingFrench: true,
  });
  assert.ok(offlineEnVoice.includes('oh-zhoor-dwee'));
  assert.ok(offlineEnVoice.includes('muh-syuh'));
  assert.ok(offlineEnVoice.includes('ohn-yohn'));

  // Custom entry override takes priority
  const customOut = prepareSpeechText('Copernic lance AbdoulOS.', 'fr-FR', {
    customEntries: [
      {
        id: 'custom-abdoulos',
        word: 'AbdoulOS',
        pattern: convertWordToRegexPattern('AbdoulOS'),
        phoneticFr: 'Ab-doul O-Èsse',
        phoneticEn: 'Ab-dool O-S',
        ipa: '/ab.dul o.ɛs/',
        category: 'custom',
        lang: 'both',
        enabled: true,
      },
    ],
  });
  assert.ok(customOut.includes('Ab-doul O-Èsse'));
});
