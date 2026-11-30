import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createAlbumFlowMcpServer, createPipeCaller } from "./server.js";
import { STYLE_GUIDE } from "./style-guide.js";

/**
 * Avvio del server MCP di Album Flow. Lo esegue il client AI del fotografo con l'Electron di Album Flow:
 * `ELECTRON_RUN_AS_NODE=1 <Album Flow.exe> main.js --endpoint <file> [--launch <Album Flow.exe>]`.
 * stdout è riservato al protocollo MCP: i messaggi per le persone vanno su stderr.
 */
function argument(name: string): string | null {
  const index = process.argv.indexOf(name);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : null;
}

const endpointFile = argument("--endpoint");
if (!endpointFile) {
  process.stderr.write("Album Flow MCP: manca --endpoint <file>. Collega di nuovo l'AI dal tasto Connetti di Album Flow.\n");
  process.exit(2);
}

const call = createPipeCaller({ endpointFile, launchExe: argument("--launch") });
const server = createAlbumFlowMcpServer(call, STYLE_GUIDE);
await server.connect(new StdioServerTransport());
