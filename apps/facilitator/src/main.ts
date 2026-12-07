import { loadConfig } from "./config.js";
import { createFacilitator } from "./facilitator.js";
import { createFacilitatorServer } from "./server.js";
import { createSponsorSigner } from "./signer.js";

const config = loadConfig(process.env);
const signer = await createSponsorSigner(config);
const server = createFacilitatorServer({
  facilitator: createFacilitator(signer),
  payTo: config.payTo,
});

server.listen(config.port, "0.0.0.0", () => {
  console.log(
    `facilitator listening on ${config.port}, sponsor ${signer.getAddress()}, payTo ${config.payTo}`,
  );
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
