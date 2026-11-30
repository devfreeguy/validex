// PRD-00 item 6: can build_register output be fed to the browser wallet?
// The wallet's sendTransaction takes JSON parameters plus a schema, so this
// fetches the contract's embedded schema from testnet and checks that the
// SDK re-serializes the builder's parameter_json to the same bytes.
import { readFileSync, writeFileSync } from 'node:fs';
import { ContractAddress, ContractName, EntrypointName, serializeUpdateContractParameters, getEnergyCost } from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';

const client = new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl(), { timeout: 30_000 });
const info = await client.getInstanceInfo(ContractAddress.create(12802, 0));
const moduleRef = info.sourceModule;
console.log('instance', String(info.name?.value ?? info.name), 'module', String(moduleRef.moduleRef ?? moduleRef));
console.log('entrypoints', info.methods.map((m) => m.value ?? String(m)).join(', '));
const schema = await client.getEmbeddedSchema(moduleRef);
console.log('embedded schema bytes', schema ? Buffer.from(schema.buffer ?? schema).length : 'none');
writeFileSync('out/cis8004-schema.b64', Buffer.from(schema.buffer ?? schema).toString('base64'));

const build = (file) => JSON.parse(JSON.parse(readFileSync(file)).result.content[0].text);
const cases = [build('out/mcp-build_register-testnet.json')];
const uri = await fetch('https://agent-registry-mcp.concordium.com/v1/build-set-agent-uri/JyP9XhWi7SMJS7WQfCw7V?metadata_hash_hex=' + '11'.repeat(32));
cases.push(await uri.json());
for (const c of cases) {
  const [contract, entrypoint] = c.receive_name.split('.');
  try {
    const out = serializeUpdateContractParameters(ContractName.fromString(contract), EntrypointName.fromString(entrypoint), c.parameter_json, schema.buffer ?? schema);
    const hex = Buffer.from(out.buffer).toString('hex');
    console.log(c.receive_name, 'JSON re-serializes to parameter_hex:', hex === c.parameter_hex);
    if (hex !== c.parameter_hex) console.log(' sdk ', hex, '\n mcp ', c.parameter_hex);
  } catch (e) {
    console.log(c.receive_name, 'serialize failed:', e.message ?? e);
  }
}
process.exit(0);
