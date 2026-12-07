// Registers Validex in the Concordium Agent Registry on TESTNET (PRD-01).
//
//   node scripts/concordium/register-agent.mjs <step>
//
//   build-card  write the card (without a token) with build_agent_card
//   register    mint the agent for the card that is live at agent_uri
//   add-badge   add the get_badge_json extension to the card
//   set-uri     pin the hash of the live card with build_set_agent_uri
//   verify      verify_agent_card and check_badge
//
// register and set-uri sign with the owner account. Set VALIDEX_OWNER_KEY_PATH
// to its exported key file, which stays outside the repository and is never
// printed. Deploy between build-card and register, and between add-badge and
// set-uri. Public results are kept in agent.testnet.json next to this file.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const CARD_PATH = join(ROOT, 'apps/api/src/well-known/assets/agent-card.json');
const STATE_PATH = join(HERE, 'agent.testnet.json');

const NETWORK = 'testnet';
const GENESIS = '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796';
const REGISTRY_URL =
  process.env.CONCORDIUM_REGISTRY_URL || 'https://agent-registry-mcp.concordium.com';
const GRPC = process.env.CONCORDIUM_GRPC_ENDPOINT || 'grpc.testnet.concordium.com:20000';
const SITE = 'https://testnet.validex.space';
const AGENT_URI = `${SITE}/.well-known/agent-card.json`;
const OWNER = '4Ynxuc9yQyzowNajsFd6BZnj4LXKBq2jrbQiv38xXUJnSUnzu3';
const EXPLORER = (hash) => `https://ccdexplorer.io/testnet/transaction/${hash}`;

const SKILLS = [
  ['security', 'Security Check', 'TLS certificates, HTTP security headers, SPF, DMARC and DNS configuration.', '$0.05'],
  ['trust', 'Trust Check', 'HTTPS, domain age, policy pages, MX records and Concordium testnet agent verification.', '$0.05'],
  ['web', 'Web Presence Check', 'Pricing page, documentation, blog, careers and contact channels.', '$0.06'],
  ['engineering', 'Engineering Check', 'Public GitHub activity, contributors, releases and known vulnerabilities.', '$0.08'],
  ['ai', 'AI Analysis', 'All categories with an AI health verdict, risk factors and recommendations.', '$0.15'],
  ['compare', 'Compare', 'Ranks 2 to 5 startup domains across all categories.', '$0.15'],
  ['quick', 'Quick Validation', 'Security and trust checks with an AI summary.', '$0.20'],
  ['full', 'Full Validation', 'Every category with full evidence and AI interpretation.', '$0.35'],
].map(([tier, name, description, price]) => ({
  id: `validate-${tier}`,
  name: `Validex ${name}`,
  description: `${description} ${price} per call. POST ${SITE}/v1/validate/${tier}`,
  tags: ['x402', 'algorand', 'validation'],
}));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const state = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : {};
const saveState = (patch) => {
  Object.assign(state, patch);
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
};

async function tool(name, args) {
  const response = await fetch(`${REGISTRY_URL}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: { ...args, network: NETWORK } },
    }),
  });
  const body = await response.json();
  const text = body.result?.content?.[0]?.text;
  if (!text || body.result.isError) {
    throw new Error(`${name} failed: ${text ?? JSON.stringify(body.error)}`);
  }
  const result = JSON.parse(text);
  if (result === null) throw new Error(`${name} returned null`);
  if (result.network && result.network !== NETWORK) {
    throw new Error(`${name} answered for ${result.network}, not ${NETWORK}`);
  }
  return result;
}

/** The deployed card must be byte for byte the one in the repository. */
async function liveCardHash() {
  const local = sha256(readFileSync(CARD_PATH));
  const response = await fetch(AGENT_URI, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${AGENT_URI} answered ${response.status}`);
  const live = sha256(Buffer.from(await response.arrayBuffer()));
  if (live !== local) {
    throw new Error(`The live card (${live}) is not the local card (${local}). Deploy first.`);
  }
  return live;
}

async function loadChain() {
  const require = createRequire(join(ROOT, 'apps/api/package.json'));
  const load = (name) => import(pathToFileURL(require.resolve(name)).href);
  const sdk = await load('@concordium/web-sdk');
  const nodejs = await load('@concordium/web-sdk/nodejs');
  const [host, port] = GRPC.split(':');
  const client = new nodejs.ConcordiumGRPCNodeClient(
    host,
    Number(port),
    nodejs.credentials.createSsl(),
    { timeout: 90_000 },
  );
  const { genesisBlock } = await client.getConsensusStatus();
  if (sdk.BlockHash.toHexString(genesisBlock) !== GENESIS) {
    throw new Error('The node is not on testnet');
  }
  return { sdk, client };
}

/**
 * Signs and sends one contract update built by the registry. The hash is saved
 * under `txKey` as soon as the node accepts it, so a dropped connection never
 * leads to a second send: running the step again picks up that transaction.
 */
async function sendUpdate(built, txKey) {
  const keyPath = process.env.VALIDEX_OWNER_KEY_PATH;
  if (!keyPath) throw new Error('Set VALIDEX_OWNER_KEY_PATH');
  const { sdk, client } = await loadChain();

  let wallet;
  try {
    wallet = sdk.parseWallet(readFileSync(keyPath, 'utf8'));
  } catch {
    // A parser message can quote the file.
    throw new Error('Could not load the owner key file');
  }
  if (wallet.value.address !== OWNER) {
    throw new Error(`The key file is for ${wallet.value.address}, expected ${OWNER}`);
  }
  const sender = sdk.AccountAddress.fromBase58(OWNER);
  const { nonce } = await client.getNextAccountNonce(sender);

  const transaction = sdk.Transaction.updateContract(
    {
      amount: sdk.CcdAmount.zero(),
      address: sdk.ContractAddress.create(
        built.contract_address.index,
        built.contract_address.subindex,
      ),
      receiveName: sdk.ReceiveName.fromString(built.receive_name),
      message: sdk.Parameter.fromHexString(built.parameter_hex),
    },
    sdk.Energy.create(built.suggested_energy),
  )
    .addMetadata({ sender, nonce, expiry: sdk.TransactionExpiry.futureMinutes(5) })
    .build();
  const signed = await sdk.Transaction.signAndFinalize(
    transaction,
    sdk.buildAccountSigner(wallet),
  );
  const hash = await client.sendTransaction(signed);
  const txHash = sdk.TransactionHash.toHexString(hash);
  saveState({ [txKey]: txHash });
  console.log(`sent ${txHash}`);
  return confirm(txKey);
}

/** Waits for a saved transaction and records its fee. */
async function confirm(txKey) {
  const txHash = state[txKey];
  const { sdk, client } = await loadChain();
  const { summary } = await client.waitForTransactionFinalization(
    sdk.TransactionHash.fromHexString(txHash),
    90_000,
  );
  if (summary.transactionType !== 'update') {
    const reason = JSON.stringify(summary.rejectReason, (_, v) =>
      typeof v === 'bigint' ? String(v) : v,
    );
    saveState({ [txKey]: undefined });
    throw new Error(`Transaction ${txHash} was rejected: ${reason}`);
  }
  console.log(`finalized, fee ${Number(summary.cost) / 1e6} CCD: ${EXPLORER(txHash)}`);
  saveState({ [txKey.replace(/Tx$/, 'FeeMicroCcd')]: String(summary.cost) });
}

async function check() {
  if (!state.badge) return null;
  const response = await fetch(
    `${REGISTRY_URL}/v1/check-badge/${state.badge}?network=${NETWORK}`,
  );
  return response.json();
}

/** The new agent's token ID, from the agents this owner holds in the indexer. */
async function findTokenId(hashHex) {
  const indexer =
    process.env.CONCORDIUM_INDEXER_URL || 'https://agent-registry-indexer.concordium.com';
  for (let attempt = 0; attempt < 30; attempt++) {
    const response = await fetch(`${indexer}/agents?network=${NETWORK}&owner=${OWNER}`);
    const body = await response.json();
    const agent = body.agents?.find(
      (a) => a.agent_uri === AGENT_URI && a.metadata_hash_hex === hashHex,
    );
    if (agent) return agent.token_id;
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  throw new Error('The indexer did not list the new agent. Run register again to retry.');
}

const steps = {
  async 'build-card'() {
    if (state.badge) throw new Error('Already registered: use add-badge');
    const built = await tool('build_agent_card', {
      name: 'Validex',
      description:
        'Startup validation API: security, trust, web presence and engineering analysis, ' +
        'alone or as a full report with AI interpretation. Paid per call with x402 ' +
        '(version 2, exact scheme, USDC on Algorand testnet): call without PAYMENT-SIGNATURE ' +
        'to receive the 402 requirements. Report hashes are anchored on Concordium testnet.',
      agent_uri: AGENT_URI,
      owner_account: OWNER,
      version: '1.0.0',
      skills: SKILLS,
      provider: { organization: 'Validex', url: 'https://validex.space' },
      documentation_url: `${SITE}/llms.txt`,
      services: {
        api: `${SITE}/v1`,
        x402: `${SITE}/.well-known/x402`,
        openapi: `${SITE}/openapi.json`,
        verify: `${SITE}/v1/validate/{analysisId}/verify`,
      },
    });
    writeFileSync(CARD_PATH, built.agent_card_json);
    console.log(`card written, sha256 ${sha256(readFileSync(CARD_PATH))}`);
  },

  async register() {
    if ((await check())?.badge_valid) {
      console.log(`Already registered and valid: token ${state.tokenId}, badge ${state.badge}`);
      return;
    }
    if (state.badge) {
      console.log(`Already registered: token ${state.tokenId}, badge ${state.badge}`);
      return;
    }
    if (!state.registerTx) {
      const hashHex = await liveCardHash();
      const built = await tool('build_register', {
        sender: OWNER,
        agent_uri: AGENT_URI,
        metadata_hash_hex: hashHex,
      });
      saveState({ registeredCardSha256: hashHex });
      await sendUpdate(built, 'registerTx');
    } else {
      await confirm('registerTx');
    }
    const tokenId = await findTokenId(state.registeredCardSha256);
    const info = await tool('contract_info', {});
    const address = await fetch(`${REGISTRY_URL}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'token_address',
          arguments: {
            contract_index: info.cis8004_contract.index,
            contract_subindex: info.cis8004_contract.subindex,
            token_id: tokenId,
          },
        },
      }),
    }).then((r) => r.json());
    const badge = JSON.parse(address.result.content[0].text).token_address;
    saveState({ tokenId, badge });
    console.log(`token ID ${tokenId}\nbadge ${badge}\n${EXPLORER(state.registerTx)}`);
  },

  async 'add-badge'() {
    if (!state.badge) throw new Error('Run register first');
    const badge = await tool('get_badge_json', { token_address: state.badge });
    const card = JSON.parse(readFileSync(CARD_PATH, 'utf8'));
    const extensions = (card.capabilities.extensions ?? []).filter(
      (e) => e.uri !== badge.extension.uri,
    );
    card.capabilities.extensions = [...extensions, badge.extension];
    card.registrations = [badge.registrations_entry];
    writeFileSync(CARD_PATH, JSON.stringify(card, null, 2));
    console.log(`badge added, sha256 ${sha256(readFileSync(CARD_PATH))}`);
  },

  async 'set-uri'() {
    if (!state.badge) throw new Error('Run register first');
    const hashHex = await liveCardHash();
    // Already sent for this card: wait for that transaction, do not resend.
    if (state.setUriTx && state.cardSha256 === hashHex) {
      await confirm('setUriTx');
      return;
    }
    const tokenIdHex = Buffer.alloc(8);
    tokenIdHex.writeBigUInt64LE(BigInt(state.tokenId));
    const built = await tool('build_set_agent_uri', {
      token_id: tokenIdHex.toString('hex'),
      agent_uri: AGENT_URI,
      metadata_hash_hex: hashHex,
      sender: OWNER,
    });
    saveState({ cardSha256: hashHex });
    await sendUpdate(built, 'setUriTx');
  },

  async verify() {
    const card = await tool('verify_agent_card', { token_id: state.tokenId });
    console.log('verify_agent_card', JSON.stringify(card, null, 2));
    console.log('check_badge', JSON.stringify(await check(), null, 2));
  },
};

const step = steps[process.argv[2]];
if (!step) {
  console.error(`Usage: node register-agent.mjs <${Object.keys(steps).join('|')}>`);
  process.exit(1);
}
try {
  await step();
  process.exit(0);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
