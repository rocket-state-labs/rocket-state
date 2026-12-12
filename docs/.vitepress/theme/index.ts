import type { Theme } from 'vitepress';
import { h } from 'vue';
import DefaultTheme from 'vitepress/theme';
import AdapterEntries from './components/AdapterEntries.vue';
import { blogLayoutSlots, registerBlogComponents } from './blog/register';
import { registerHubComponents } from './hub/register';
import AdapterScene from './components/AdapterScene.vue';
import AddedSize from './components/AddedSize.vue';
import BenchChart from './components/BenchChart.vue';
import BenchGap from './components/BenchGap.vue';
import BenchHeadline from './components/BenchHeadline.vue';
import BenchRaces from './components/BenchRaces.vue';
import BenchSampleCount from './components/BenchSampleCount.vue';
import Card from './components/Card.vue';
import Cards from './components/Cards.vue';
import CodeCompare from './components/CodeCompare.vue';
import CopyOnWrite from './components/CopyOnWrite.vue';
import DevtoolsDemo from './components/DevtoolsDemo.vue';
import DiamondDiagram from './components/DiamondDiagram.vue';
import DocEyebrow from './components/DocEyebrow.vue';
import EntryPoints from './components/EntryPoints.vue';
import HomePage from './components/HomePage.vue';
import HowItWorks from './components/HowItWorks.vue';
import LandingPage from './landing/LandingPage.vue';
import RocketMark from './landing/RocketMark.vue';
import AgentScene from './landing/scene/AgentScene.vue';
import LaunchDiagram from './components/LaunchDiagram.vue';
import ItemPodsDiagram from './components/ItemPodsDiagram.vue';
import ComparatorDiagram from './components/ComparatorDiagram.vue';
import PersistDiagram from './components/PersistDiagram.vue';
import RestoreDiagram from './components/RestoreDiagram.vue';
import RestorePodsDiagram from './components/RestorePodsDiagram.vue';
import RenderScopeDiagram from './components/RenderScopeDiagram.vue';
import LocalPodsDiagram from './components/LocalPodsDiagram.vue';
import EffectLifeDiagram from './components/EffectLifeDiagram.vue';
import SharedPodDiagram from './components/SharedPodDiagram.vue';
import LeafDiffDiagram from './components/LeafDiffDiagram.vue';
import TestIsolationDiagram from './components/TestIsolationDiagram.vue';
import TypeFlowDiagram from './components/TypeFlowDiagram.vue';
import OwnerDiagram from './components/OwnerDiagram.vue';
import UndoDiagram from './components/UndoDiagram.vue';
import LoopGuardDiagram from './components/LoopGuardDiagram.vue';
import FromGlance from './components/FromGlance.vue';
import BridgeDiagram from './components/BridgeDiagram.vue';
import LibraryLogo from './components/LibraryLogo.vue';
import LibraryMenuLink from './components/LibraryMenuLink.vue';
import AgentDoors from './components/AgentDoors.vue';
import AgentFlow from './components/AgentFlow.vue';
import EventAnatomy from './components/EventAnatomy.vue';
import LibraryGrid from './components/LibraryGrid.vue';
import MovedAnchors from './components/MovedAnchors.vue';
import ToolDeck from './components/ToolDeck.vue';
import LiveProof from './components/LiveProof.vue';
import LiveStage from './components/LiveStage.vue';
import ProofTiles from './components/ProofTiles.vue';
import ReactVersions from './components/ReactVersions.vue';
import RecipeSource from './components/RecipeSource.vue';
import Tradeoff from './components/Tradeoff.vue';
import RenderFlash from './components/RenderFlash.vue';
import RequestLife from './components/RequestLife.vue';
import SizeChart from './components/SizeChart.vue';
import SizeLimits from './components/SizeLimits.vue';
import SyncTimeline from './components/SyncTimeline.vue';
import Verdicts from './components/Verdicts.vue';
import VerifiedReleases from './components/VerifiedReleases.vue';
import OldVersionNotice from './components/OldVersionNotice.vue';
import VersionSwitcher from './components/VersionSwitcher.vue';
import type { RocketThemeConfig } from './versions';

import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles/tokens.css';
import './styles/vitepress.css';
import './styles/visuals.css';
import './styles/components.css';
import './styles/docs.css';
import './styles/home.css';
import './styles/landing.css';
import './styles/syntax.css';
import './styles/blog.css';
import './styles/blog-article.css';
import './styles/blog-visuals.css';

/** The default VitePress theme, restyled, plus the components the pages use by name. */
const theme: Theme = {
  extends: DefaultTheme,
  // The logo is drawn inline after the name (it moves, and takes the text colour),
  // so the nav bar has no logo image
  // and every doc page says above its title where in the site it is. The header of a doc page
  // says which version of the docs it is (the home page's does not), and a doc page of an older
  // version says so above everything else.
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      'nav-bar-title-after': () => h(RocketMark),
      'nav-bar-content-after': () => h(VersionSwitcher),
      'doc-before': () => [h(OldVersionNotice), h(DocEyebrow), blogLayoutSlots['doc-before']()],
      'layout-top': blogLayoutSlots['layout-top'],
      'doc-top': blogLayoutSlots['doc-top'],
      'doc-after': blogLayoutSlots['doc-after'],
      'doc-bottom': blogLayoutSlots['doc-bottom'],
      'layout-bottom': blogLayoutSlots['layout-bottom'],
    }),
  enhanceApp({ app, router, siteData }) {
    // An older version has no home page of its own (the home page sells the newest): a move to
    // its root inside the site goes to its first doc page instead. A load of the root itself is
    // sent there by the page's head (`config.ts`).
    const docsVersion = (siteData.value.themeConfig as RocketThemeConfig).docsVersion;
    if (!docsVersion.isLatest) {
      const versionRoot = siteData.value.base;
      router.onBeforeRouteChange = (href) => {
        if (new URL(href, 'https://rocket-state.com').pathname !== versionRoot) {
          return true;
        }
        void router.go(`${versionRoot}${docsVersion.startPage}`);
        return false;
      };
    }
    registerHubComponents(app);
    registerBlogComponents(app);
    app.component('AdapterEntries', AdapterEntries);
    app.component('AdapterScene', AdapterScene);
    app.component('AddedSize', AddedSize);
    app.component('BenchChart', BenchChart);
    app.component('BenchHeadline', BenchHeadline);
    app.component('BenchRaces', BenchRaces);
    app.component('AgentScene', AgentScene);
    app.component('EntryPoints', EntryPoints);
    app.component('LibraryLogo', LibraryLogo);
    app.component('LibraryMenuLink', LibraryMenuLink);
    app.component('AgentDoors', AgentDoors);
    app.component('AgentFlow', AgentFlow);
    app.component('EventAnatomy', EventAnatomy);
    app.component('LibraryGrid', LibraryGrid);
    app.component('MovedAnchors', MovedAnchors);
    app.component('ToolDeck', ToolDeck);
    app.component('ItemPodsDiagram', ItemPodsDiagram);
    app.component('ComparatorDiagram', ComparatorDiagram);
    app.component('PersistDiagram', PersistDiagram);
    app.component('RestoreDiagram', RestoreDiagram);
    app.component('RestorePodsDiagram', RestorePodsDiagram);
    app.component('RenderScopeDiagram', RenderScopeDiagram);
    app.component('LocalPodsDiagram', LocalPodsDiagram);
    app.component('EffectLifeDiagram', EffectLifeDiagram);
    app.component('SharedPodDiagram', SharedPodDiagram);
    app.component('LeafDiffDiagram', LeafDiffDiagram);
    app.component('TestIsolationDiagram', TestIsolationDiagram);
    app.component('TypeFlowDiagram', TypeFlowDiagram);
    app.component('OwnerDiagram', OwnerDiagram);
    app.component('UndoDiagram', UndoDiagram);
    app.component('LoopGuardDiagram', LoopGuardDiagram);
    app.component('FromGlance', FromGlance);
    app.component('BridgeDiagram', BridgeDiagram);
    app.component('LiveProof', LiveProof);
    app.component('LiveStage', LiveStage);
    app.component('ProofTiles', ProofTiles);
    app.component('BenchGap', BenchGap);
    app.component('ReactVersions', ReactVersions);
    app.component('VerifiedReleases', VerifiedReleases);
    app.component('RecipeSource', RecipeSource);
    app.component('Tradeoff', Tradeoff);
    app.component('Card', Card);
    app.component('Cards', Cards);
    app.component('BenchSampleCount', BenchSampleCount);
    app.component('CodeCompare', CodeCompare);
    app.component('CopyOnWrite', CopyOnWrite);
    app.component('DevtoolsDemo', DevtoolsDemo);
    app.component('DiamondDiagram', DiamondDiagram);
    app.component('HomePage', HomePage);
    app.component('HowItWorks', HowItWorks);
    app.component('LandingPage', LandingPage);
    app.component('LaunchDiagram', LaunchDiagram);
    app.component('RenderFlash', RenderFlash);
    app.component('RequestLife', RequestLife);
    app.component('SizeChart', SizeChart);
    app.component('SizeLimits', SizeLimits);
    app.component('SyncTimeline', SyncTimeline);
    app.component('Verdicts', Verdicts);
  },
};

export default theme;
