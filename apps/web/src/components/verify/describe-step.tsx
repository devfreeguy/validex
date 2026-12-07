'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { founderApi } from '@/lib/founder-api';
import type { AgentForm } from '@/lib/founder-progress';
import { ActionButton, StepCard, type StepProps } from './shared';

export function DescribeStep({ progress, update, busy, run }: StepProps) {
  const { form } = progress;
  const [domain, setDomain] = useState('');
  const set = (patch: Partial<AgentForm>) =>
    update({ form: { ...form, ...patch } });

  const skills = form.skills.filter((s) => s.name.trim() && s.description.trim());
  const ready =
    form.name.trim() &&
    form.description.trim() &&
    form.cardUrl.startsWith('https://') &&
    skills.length > 0;

  function build() {
    run('Building the card', async () => {
      const built = await founderApi.agentCard({
        account: progress.account as string,
        name: form.name.trim(),
        description: form.description.trim(),
        agentUri: form.cardUrl.trim(),
        skills,
        services: Object.fromEntries(
          form.services
            .filter((s) => s.name.trim() && s.url.trim())
            .map((s) => [s.name.trim(), s.url.trim()]),
        ),
      });
      update({
        form: { ...form, cardUrl: form.cardUrl.trim() },
        card: built.agent_card_json,
        cardHash: built.metadata_hash_hex,
      });
    });
  }

  return (
    <StepCard title="Describe your agent">
      <p className="text-muted-foreground">
        If your agent accepts x402 payments, say so in the description and add
        it as a service.
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="agent-name">Name</Label>
        <Input
          id="agent-name"
          maxLength={80}
          value={form.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="agent-description">Description</Label>
        <textarea
          id="agent-description"
          rows={3}
          maxLength={1000}
          value={form.description}
          onChange={(e) => set({ description: e.target.value })}
          className="w-full rounded-2xl border border-input bg-background px-4 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-medium">Skills</legend>
        {form.skills.map((skill, index) => (
          <div key={index} className="flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label={`Skill ${index + 1} name`}
              placeholder="Skill name"
              className="sm:max-w-48"
              value={skill.name}
              onChange={(e) =>
                set({
                  skills: form.skills.map((s, i) =>
                    i === index ? { ...s, name: e.target.value } : s,
                  ),
                })
              }
            />
            <Input
              aria-label={`Skill ${index + 1} description`}
              placeholder="What it does"
              value={skill.description}
              onChange={(e) =>
                set({
                  skills: form.skills.map((s, i) =>
                    i === index ? { ...s, description: e.target.value } : s,
                  ),
                })
              }
            />
            {form.skills.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove skill ${index + 1}`}
                onClick={() =>
                  set({ skills: form.skills.filter((_, i) => i !== index) })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1.5 self-start"
          onClick={() =>
            set({ skills: [...form.skills, { name: '', description: '' }] })
          }
        >
          <Plus className="h-4 w-4" />
          Add skill
        </Button>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-medium">
          Service endpoints (optional)
        </legend>
        {form.services.map((service, index) => (
          <div key={index} className="flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label={`Service ${index + 1} name`}
              placeholder="api"
              className="sm:max-w-48"
              value={service.name}
              onChange={(e) =>
                set({
                  services: form.services.map((s, i) =>
                    i === index ? { ...s, name: e.target.value } : s,
                  ),
                })
              }
            />
            <Input
              aria-label={`Service ${index + 1} URL`}
              placeholder="https://api.example.com"
              value={service.url}
              onChange={(e) =>
                set({
                  services: form.services.map((s, i) =>
                    i === index ? { ...s, url: e.target.value } : s,
                  ),
                })
              }
            />
          </div>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1.5 self-start"
          onClick={() =>
            set({ services: [...form.services, { name: '', url: '' }] })
          }
        >
          <Plus className="h-4 w-4" />
          Add service
        </Button>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="agent-domain">Your domain</Label>
        <Input
          id="agent-domain"
          placeholder="example.com"
          value={domain}
          onChange={(e) => {
            setDomain(e.target.value);
            const host = e.target.value
              .trim()
              .replace(/^https?:\/\//, '')
              .replace(/\/.*$/, '');
            set({
              cardUrl: host
                ? `https://${host}/.well-known/agent-card.json`
                : '',
            });
          }}
        />
        <Label htmlFor="agent-card-url" className="mt-2">
          Card URL
        </Label>
        <Input
          id="agent-card-url"
          value={form.cardUrl}
          onChange={(e) => set({ cardUrl: e.target.value })}
        />
        <p className="text-muted-foreground">
          Change the path if your host does not serve folders that start with a
          dot, for example https://example.com/agent-card.json.
        </p>
      </div>

      <ActionButton
        busy={busy}
        label="Build my agent card"
        disabled={!ready}
        onClick={build}
      />
    </StepCard>
  );
}
