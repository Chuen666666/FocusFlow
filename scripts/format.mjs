import {globSync, readFileSync, writeFileSync} from 'node:fs';
import {extname} from 'node:path';
import * as prettier from 'prettier';
import {parsers} from 'prettier/plugins/html';
import {getCSSLanguageService, TextDocument} from 'vscode-css-languageservice';

const write = process.argv.includes('--write');
const css = getCSSLanguageService();
const cssOptions = {
    tabSize: 2,
    insertSpaces: true,
    braceStyle: 'collapse',
    newlineBetweenSelectors: false,
    newlineBetweenRules: true,
    spaceAroundSelectorSeparator: true,
    preserveNewLines: false,
    maxPreserveNewLines: 1
};

const paths = new Set(
    globSync(
        [
            '**/*.{js,mjs,json,webmanifest,html,css,yaml,yml}',
            '.github/**/*.yml',
            '.prettierrc.json',
            '.markdownlint.json'
        ],
        {exclude: ['node_modules', '.git', '.wrangler', '.firebase', 'package-lock.json']}
    )
);

async function omitHtmlVoidSlashes(formatted) {
    const edits = [];
    const root = await parsers.html.parse(formatted, {parser: 'html'});
    function visit(node) {
        let previous = node.prev;
        while (previous?.kind === 'text' && !previous.value.trim()) {
            previous = previous.prev;
        }
        if (previous?.kind === 'comment' && previous.value.trim() === 'prettier-ignore') {
            return;
        }
        if (node.kind === 'element' && !node.namespace && node.tagDefinition?.isVoid && node.isSelfClosing) {
            const {start, end} = node.startSourceSpan;
            const tag = formatted.slice(start.offset, end.offset);
            const suffix = /[ \t]*\/(?=>$)/.exec(tag);
            if (suffix) {
                const linePrefix = tag.slice(tag.lastIndexOf('\n', suffix.index) + 1, suffix.index);
                edits.push([linePrefix.trim() ? start.offset + suffix.index : end.offset - 2, end.offset - 1]);
            }
        }
        for (const child of node.children ?? []) {
            visit(child);
        }
    }
    visit(root);
    for (const [start, end] of edits.reverse()) {
        formatted = formatted.slice(0, start) + formatted.slice(end);
    }
    return formatted;
}

async function formatFile(path, source) {
    const extension = extname(path);
    if (extension === '.css') {
        const document = TextDocument.create(path, 'css', 0, source);
        return TextDocument.applyEdits(document, css.format(document, undefined, cssOptions)).trimEnd() + '\n';
    }

    const options = await prettier.resolveConfig(path);
    const formatted = await prettier.format(source, {...options, filepath: path});
    return extension === '.html' ? omitHtmlVoidSlashes(formatted) : formatted;
}

for (const path of [...paths].sort()) {
    const source = readFileSync(path, 'utf8');
    const formatted = await formatFile(path, source.replaceAll('\r\n', '\n'));
    if (source === formatted) {
        continue;
    }
    if (write) {
        writeFileSync(path, formatted);
    } else {
        process.exitCode = 1;
    }
    console.log(path);
}
if (process.exitCode) {
    console.error('Run npm run format to apply the repository formatting rules.');
}
