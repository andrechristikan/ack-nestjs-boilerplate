import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { Project } from '@generated/prisma-client/client';
import { ProjectService } from '@modules/project/services/project.service';
import { ProjectGetByIdByAdminUseCase } from '@modules/project/use-cases/project.get-by-id-by-admin.use-case';

describe('ProjectGetByIdByAdminUseCase', () => {
    const projectService: MockProxy<ProjectService> = mock<ProjectService>();

    let useCase: ProjectGetByIdByAdminUseCase;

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

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ProjectGetByIdByAdminUseCase,
                { provide: ProjectService, useValue: projectService },
            ],
        }).compile();

        useCase = module.get(ProjectGetByIdByAdminUseCase);
    });

    describe('execute', () => {
        it('wraps the resolved project in the response envelope', async () => {
            projectService.getByIdByAdmin.mockResolvedValue(project);

            const result = await useCase.execute(
                '019b0000-0000-7000-8000-000000000011'
            );

            expect(result).toEqual({ data: project });
            expect(projectService.getByIdByAdmin).toHaveBeenCalledWith(
                '019b0000-0000-7000-8000-000000000011'
            );
        });
    });
});
