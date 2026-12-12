// `node --import ./register.mjs ...`: Node runs the .ts and .tsx files of this folder (tsx-hooks.mjs).
import { register } from 'node:module';

register('./tsx-hooks.mjs', import.meta.url);
