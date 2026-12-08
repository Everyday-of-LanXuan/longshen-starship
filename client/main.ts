import { bindEvents, init } from './events.ts';
import { renderCreate, renderHeader, renderTabs } from './render.ts';

bindEvents();
renderTabs();
renderCreate();
renderHeader();
init();
