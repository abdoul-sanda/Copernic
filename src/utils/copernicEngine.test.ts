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
  assert.ok(prompt.includes('Règle Télémétrie'));
  assert.equal(prompt.includes('Alertes matérielles critiques'), false);

  const alertPrompt = buildPersonalizedSystemPrompt('Base.', { userTitle: 'Patron' }, [], [], [], ['CPU critique à 97%']);
  assert.ok(alertPrompt.includes('CPU critique à 97%'));
});

test('normalizeTextForSpeech converts English tech terms for natural French TTS pronunciation', () => {
  const normalized = normalizeTextForSpeech('Lance **OpenCode** sur `GitHub` via Bluetooth et WebRTC.', 'fr-FR');
  assert.ok(normalized.includes('Opène Code'));
  assert.ok(normalized.includes('Guite-heub'));
  assert.ok(normalized.includes('Bloutouf'));
  assert.ok(normalized.includes('Web R-T-C'));
  assert.equal(normalized.includes('**'), false);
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

test('DEFAULT_PREFERENCES uses calm unhurried male voice Charon', () => {
  assert.equal(DEFAULT_PREFERENCES.prebuiltVoice, 'Charon');
  assert.ok(DEFAULT_PREFERENCES.voiceRate <= 0.92);
  assert.ok(DEFAULT_PREFERENCES.voicePitch <= 0.9);
});

test('cleanGpuRendererName extracts real GPU model from ANGLE strings', () => {
  assert.equal(
    cleanGpuRendererName('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)'),
    'NVIDIA GeForce RTX 4070 (0x00002786)',
  );
  assert.equal(cleanGpuRendererName('Apple M2 Pro'), 'Apple M2 Pro');
});
