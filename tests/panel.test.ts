import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFieldPanel,
  buildSettingsPanel,
  SETTINGS_FIELDS,
  type PanelSection,
} from '../src/ui/settings-panel.js';
import {
  MODERATION_CATEGORIES,
  SETTINGS_SECTIONS,
  resolveSettings,
} from '../src/domain/settings.js';
import { commandJson } from '../src/commands/index.js';

const settings = resolveSettings(null);

function assertValidRows(rows: ReturnType<typeof buildSettingsPanel>['components'], label: string): void {
  assert.ok(rows.length <= 5, `${label}: Discord allows at most 5 action rows (got ${rows.length})`);
  for (const row of rows) {
    const json = row.toJSON();
    assert.ok(json.components.length >= 1 && json.components.length <= 5, `${label}: each row needs 1–5 components`);
    for (const component of json.components) {
      const customId = (component as { custom_id?: string }).custom_id;
      if (customId) assert.ok(customId.length <= 100, `${label}: custom id longer than 100 chars: ${customId}`);
      const componentLabel = (component as { label?: string }).label;
      if (componentLabel) assert.ok(componentLabel.length <= 80, `${label}: button label too long`);
      const options = (component as { options?: { label: string; value: string; description?: string }[] }).options;
      if (options) {
        assert.ok(options.length <= 25, `${label}: too many select options`);
        for (const option of options) {
          assert.ok(option.label.length <= 100, `${label}: select option label too long`);
          assert.ok(!option.description || option.description.length <= 100, `${label}: option description too long`);
        }
      }
    }
  }
}

test('every settings section produces a valid component layout', () => {
  const sections: PanelSection[] = ['home', ...SETTINGS_SECTIONS];
  for (const section of sections) {
    const view = buildSettingsPanel({ settings, section });
    assert.ok(view.embeds.length === 1);
    assertValidRows(view.components, `section ${section}`);
  }
});

test('every moderation category editor produces a valid layout', () => {
  for (const category of MODERATION_CATEGORIES) {
    const view = buildSettingsPanel({ settings, section: 'categories', focusCategory: category });
    assertValidRows(view.components, `category ${category}`);
  }
});

test('every editable field view produces a valid layout', () => {
  for (const field of SETTINGS_FIELDS) {
    const view = buildFieldPanel(settings, field, field.section);
    assertValidRows(view.components, `field ${field.path}`);
  }
});

test('data confirmation screens are valid', () => {
  for (const action of ['resetcounter', 'clearwarnings', 'clearwords', 'resetsettings', 'purgeuser:123']) {
    const view = buildSettingsPanel({ settings, section: 'data', confirmAction: action });
    assertValidRows(view.components, `confirm ${action}`);
  }
});

test('every command payload is valid Discord slash-command JSON', () => {
  const commands = commandJson() as {
    name: string;
    description: string;
    options?: {
      name: string;
      description: string;
      required?: boolean;
      options?: { name: string; description: string; required?: boolean; choices?: unknown[] }[];
      choices?: unknown[];
    }[];
  }[];
  const seen = new Set<string>();
  for (const command of commands) {
    assert.match(command.name, /^[a-z0-9_-]{1,32}$/);
    assert.ok(!seen.has(command.name), `duplicate command /${command.name}`);
    seen.add(command.name);
    assert.ok(command.description.length > 0 && command.description.length <= 100);
    assert.ok((command.options ?? []).length <= 25);
    for (const option of command.options ?? []) {
      assert.ok(option.description.length <= 100, `${command.name} ${option.name}: description too long`);
      assert.ok((option.choices ?? []).length <= 25);
      const subOptions = option.options ?? [];
      assert.ok(subOptions.length <= 25);
      let seenOptional = false;
      for (const sub of subOptions) {
        assert.ok(sub.description.length <= 100);
        if (sub.required) assert.ok(!seenOptional, `${command.name} ${option.name}: required option after an optional one`);
        else seenOptional = true;
      }
    }
  }
  assert.ok(commands.length >= 20, `expected the full command set, got ${commands.length}`);
});

