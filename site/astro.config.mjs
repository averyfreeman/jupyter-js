import { defineConfig, passthroughImageService } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightTypeDoc, { typeDocSidebarGroup } from 'starlight-typedoc';

const docsBase = process.env.DOCS_BASE ?? '/jupyter-js';

export default defineConfig({
  site: 'https://averyfreeman.github.io',
  base: docsBase,
  image: {
    service: passthroughImageService(),
  },
  integrations: [
    starlight({
      title: 'jupyter-js',
      description:
        'Browser-native interactive computational notebook powered by QuickJS WASM, Apache ECharts 6, CodeMirror 6, and Codex App-Server v2.',
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/averyfreeman/jupyter-js',
        },
      ],
      customCss: ['./src/styles/custom.css'],
      plugins: [
        starlightTypeDoc({
          entryPoints: [
            '../src/types/sandbox.ts',
            '../src/types/codex.ts',
            '../src/types/codexProtocol.ts',
            '../src/types/dataset.ts',
            '../src/types/params.ts',
            '../src/types/export.ts',
            '../src/lib/sandboxCore.ts',
            '../src/lib/sandboxClient.ts',
            '../src/lib/codexRpc.ts',
            '../src/lib/codexProxy.ts',
            '../src/lib/codexPrefs.ts',
            '../src/lib/paramParser.ts',
            '../src/lib/datasetParser.ts',
            '../src/lib/snapshotFreeze.ts',
            '../src/lib/snapshotExporters.ts',
            '../src/lib/visualExporter.ts',
            '../src/lib/historyStore.ts',
            '../src/lib/theme.ts',
            '../src/controllers/executionController.ts',
            '../src/controllers/datasetsController.ts',
            '../src/controllers/historyController.ts',
            '../src/controllers/codexSession.ts',
            '../src/components/EChartCanvas.tsx',
            '../src/components/AccordionSection.tsx',
            '../src/components/AgentPromptBar.tsx',
            '../src/components/ApprovalModal.tsx',
            '../src/components/CodeCell.tsx',
            '../src/components/DatasetsPanel.tsx',
            '../src/components/ExportBar.tsx',
            '../src/components/ParamControls.tsx',
            '../src/App.tsx',
            '../src/presets/index.ts',
            '../src/data/worldRegionsGeoJson.ts',
            '../src/data/usaRegionsGeoJson.ts',
            '../vite-plugin-codex-bridge.ts',
          ],
          tsconfig: '../tsconfig.json',
          output: 'api',
          sidebar: {
            label: 'API Reference (Generated)',
            collapsed: true,
          },
          typeDoc: {
            excludePrivate: true,
            excludeInternal: true,
            gitRevision: 'main',
            readme: 'none',
          },
        }),
      ],
      sidebar: [
        {
          label: 'Guides',
          items: [
            { label: 'Getting Started', slug: 'guides/getting-started' },
            { label: 'Params & Presets', slug: 'guides/params-and-presets' },
            { label: 'Local Datasets', slug: 'guides/local-datasets' },
            { label: 'Codex App-Server', slug: 'guides/codex-integration' },
            { label: 'Static & Animated Exports', slug: 'guides/exports' },
            { label: 'Security Model', slug: 'guides/security' },
          ],
        },
        {
          label: 'Architecture',
          items: [
            { label: 'Component Blueprint', slug: 'architecture/blueprint' },
            { label: 'Architecture Decisions (ADRs)', slug: 'architecture/adrs' },
          ],
        },
        typeDocSidebarGroup,
      ],
    }),
  ],
});
