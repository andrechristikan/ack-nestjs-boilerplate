import { expect, mock, test } from 'claude-code/testing';

const BLOCK =
    'read by agent writer (Update PR)\n  rules: 5 general + 1: authoring';
const AGENT = {
    stop_hook_active: false,
    agent_id: 'a1',
    agent_type: 'writer',
    agent_transcript_path: '/t/a1.jsonl',
} as const;

test('an agent that ends shows the block as a row with no label', async ($, on) => {
    const session = mock.session(on);
    const sent: string[] = [];
    on('session.root', () => ({ value: '/repo' }));
    on('classic.SubagentStop', () => ({}));
    on('process.run', (_, e) => {
        sent.push(
            e.argv.join(' '),
            String(JSON.parse(e.init?.stdin ?? '{}').agent_type)
        );
        return {
            value: {
                exitCode: 0,
                stdout: `${BLOCK}\n`,
                stderr: '',
                isStdoutTruncated: false,
                isStderrTruncated: false,
            },
        };
    });

    await $.classic.SubagentStop(AGENT);

    expect(sent).toEqual(['bash /repo/.claude/hooks/trace.sh', 'writer']);
    const row = session.appended().at(-1);
    expect(row?.message.name).toBe('ack-trace.read');
    expect(row?.message.content).toEqual([{ type: 'text', text: BLOCK }]);
});

test('a blocked stop shows nothing and stays blocked', async ($, on) => {
    const session = mock.session(on);
    on('session.root', () => ({ value: '/repo' }));
    on('classic.Stop', () => ({ block: 'typecheck failed' }));

    const result = await $.classic.Stop({ stop_hook_active: false });

    expect(result.block).toBe('typecheck failed');
    expect(session.appended().length).toBe(0);
});

test('a script that fails shows its error and leaves the stop as it was', async ($, on) => {
    const session = mock.session(on);
    on('session.root', () => ({ value: '/repo' }));
    on('classic.Stop', () => ({}));
    on('process.run', () => ({
        value: {
            exitCode: 1,
            stdout: '',
            stderr: 'trace.sh: No such file or directory\n',
            isStdoutTruncated: false,
            isStderrTruncated: false,
        },
    }));

    const result = await $.classic.Stop({ stop_hook_active: false });

    expect(result).toEqual({});
    expect(session.appended().at(-1)?.message.content).toEqual([
        { type: 'text', text: 'trace.sh: No such file or directory' },
    ]);
});

test('an empty answer adds no row', async ($, on) => {
    const session = mock.session(on);
    on('session.root', () => ({ value: '/repo' }));
    on('classic.Stop', () => ({}));
    on('process.run', () => ({
        value: {
            exitCode: 0,
            stdout: '',
            stderr: '',
            isStdoutTruncated: false,
            isStderrTruncated: false,
        },
    }));

    await $.classic.Stop({ stop_hook_active: false });

    expect(session.appended().length).toBe(0);
});
