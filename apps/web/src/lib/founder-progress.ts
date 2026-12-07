// The founder's half-finished registration, kept so a refresh does not lose it.
// Everything here is public: no keys and no signatures.
export interface AgentForm {
  name: string;
  description: string;
  skills: Array<{ name: string; description: string }>;
  services: Array<{ name: string; url: string }>;
  cardUrl: string;
}

export interface FounderProgress {
  account?: string;
  form: AgentForm;
  card?: string;
  cardHash?: string;
  cardHosted?: boolean;
  registerTx?: string;
  registered?: boolean;
  tokenId?: number;
  badge?: string;
  badgeCheckUrl?: string;
  badgedCard?: string;
  badgedHash?: string;
  badgedHosted?: boolean;
  setUriTx?: string;
  done?: boolean;
}

export const EMPTY_PROGRESS: FounderProgress = {
  form: {
    name: '',
    description: '',
    skills: [{ name: '', description: '' }],
    services: [],
    cardUrl: '',
  },
};

const KEY = 'validex:founder-verification:v1';

export function loadProgress(): FounderProgress {
  try {
    const saved = window.localStorage.getItem(KEY);
    return saved
      ? { ...EMPTY_PROGRESS, ...(JSON.parse(saved) as FounderProgress) }
      : EMPTY_PROGRESS;
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function saveProgress(progress: FounderProgress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Private windows can refuse storage. The flow still works.
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

/** The card with the badge extension from get_badge_json added. */
export function addBadgeToCard(
  card: string,
  extension: { uri: string },
  registration: unknown,
): string {
  const json = JSON.parse(card) as {
    capabilities?: { extensions?: Array<{ uri: string }> };
    registrations?: unknown[];
  };
  const others = (json.capabilities?.extensions ?? []).filter(
    (e) => e.uri !== extension.uri,
  );
  json.capabilities = {
    ...json.capabilities,
    extensions: [...others, extension],
  };
  json.registrations = [registration];
  return JSON.stringify(json, null, 2);
}

export function cardFileName(cardUrl: string): string {
  try {
    return new URL(cardUrl).pathname.split('/').pop() || 'agent-card.json';
  } catch {
    return 'agent-card.json';
  }
}
