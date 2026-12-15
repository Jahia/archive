import {describe, expect, it} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const srcDir = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.resolve(srcDir, '../main/resources/javascript/locales');
const locales = Object.fromEntries(['en', 'fr'].map(lng => [
    lng,
    JSON.parse(fs.readFileSync(path.join(localesDir, `${lng}.json`), 'utf-8'))
]));

// Every leaf of a nested locale object, as its dotted key
const leafKeys = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => (
    (value !== null && typeof value === 'object') ? leafKeys(value, `${prefix}${key}.`) : [`${prefix}${key}`]
));

// Every property name of a locale object, at any depth
const propertyNames = object => Object.entries(object).flatMap(([key, value]) => (
    (value !== null && typeof value === 'object') ? [key, ...propertyNames(value)] : [key]
));

const resolves = (object, key) => {
    const value = key.split('.').reduce((node, part) => node?.[part], object);
    return typeof value === 'string';
};

// The literal keys of the archive namespace that the code translates
const sourceFiles = dir => fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
        return sourceFiles(file);
    }

    return /\.jsx?$/.test(entry.name) && !/\.spec\.jsx?$/.test(entry.name) ? [file] : [];
});
const usedKeys = [...new Set(sourceFiles(srcDir).flatMap(file => [
    ...fs.readFileSync(file, 'utf-8').matchAll(/['"`](?:archive:)?((?:label|dialog|button|error|notification)\.[\w.]+)['"`]/g)
].map(match => match[1])))].sort();

// Jahia 8.2.1 to 8.2.3 run the UI on i18next 19, which splits a key on its dots and never finds
// "a.b.c" written as one flat property: the locale files must be nested objects.
describe.each(Object.keys(locales))('locales/%s.json', lng => {
    it('is nested: no property name holds a dot', () => {
        expect(propertyNames(locales[lng]).filter(name => name.includes('.'))).toEqual([]);
    });

    it('has the same keys as en.json', () => {
        expect(leafKeys(locales[lng]).sort()).toEqual(leafKeys(locales.en).sort());
    });

    it('translates every key the code uses', () => {
        expect(usedKeys.length).toBeGreaterThan(0);
        const missing = usedKeys.filter(key => !resolves(locales[lng], key) &&
            !resolves(locales[lng], `${key}_one`) && !resolves(locales[lng], `${key}_plural`));
        expect(missing).toEqual([]);
    });
});
