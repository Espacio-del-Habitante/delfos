import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

register('./mock-rn.mjs', pathToFileURL('./scripts/'));
register('./ts-ext.mjs', pathToFileURL('./scripts/'));
