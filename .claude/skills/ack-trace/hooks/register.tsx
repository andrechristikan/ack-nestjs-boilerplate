import type { EngineInterface, Register } from 'claude-code';

// Gives the stop event to trace.sh and shows its output, or its error when it fails, as a row of its own.
async function show($: EngineInterface, event: object): Promise<void> {
    const root = await $.session.root();
    const { exitCode, stdout, stderr } = await $.process.run(
        ['bash', `${root}/.claude/hooks/trace.sh`],
        {
            env: { CLAUDE_PROJECT_DIR: root },
            stdin: JSON.stringify(event),
        }
    );
    const text = (exitCode === 0 ? stdout : stderr).trim();
    if (text !== '') {
        await $.session.append({
            message: {
                type: 'system',
                name: 'ack-trace.read',
                content: [{ type: 'text', text }],
            },
        });
    }
}

export const register: Register = on => {
    // A blocked stop is not the end: the agent or the session goes on and stops again.
    on('classic.SubagentStop', async ($, e, next) => {
        const result = await next(e);
        if (result.block === undefined) await show($, e);
        return result;
    });

    on('classic.Stop', async ($, e, next) => {
        const result = await next(e);
        if (result.block === undefined) await show($, e);
        return result;
    });

    on('ui.render', { plugin: 'ack-trace', component: 'read' }, ($, e) => {
        const { Box, Text } = $.ui.resolve(e);
        return (
            <Box>
                <Text dimColor>{String(e.props.text)}</Text>
            </Box>
        );
    });
};
