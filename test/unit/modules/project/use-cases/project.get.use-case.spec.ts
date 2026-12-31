import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { Project } from '@generated/prisma-client/client';
import { ProjectGetUseCase } from '@modules/project/use-cases/project.get.use-case';
import { buildProjectContext } from '@test/unit/helpers/test.unit.request.helper';

describe('ProjectGetUseCase', () => {
    let useCase: ProjectGetUseCase;

    const project: Project = {
        id: '019b0000-0000-7000-8000-000000000011',
        workspaceId: '019b0000-0000-7000-8000-000000000012',
        name: 'Website Revamp',
        slug: 'p-abc123',
        description: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
    };

    const projectContext = buildProjectContext(project, null);

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [ProjectGetUseCase],
        }).compile();

        useCase = module.get(ProjectGetUseCase);
    });

    describe('execute', () => {
        it('wraps the current project in the response envelope', async () => {
            const result = await useCase.execute(projectContext);

            expect(result).toEqual({ data: project });
        });
    });
});
