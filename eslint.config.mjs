import { readFileSync, readdirSync } from 'node:fs';
import boundaries from 'eslint-plugin-boundaries';
import eslintConfigPrettier from 'eslint-config-prettier';
import security from 'eslint-plugin-security';
import tsEsLintPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import tsEslint from 'typescript-eslint';

/** Facts read from the source at load: the @Global() feature modules and the imports between the kits. */

/** The directory that holds the feature modules. */
const modulesRoot = `${import.meta.dirname}/src/modules`;

/** The names of the feature modules whose module file declares @Global(). */
const globalModules = readdirSync(modulesRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .filter(entry =>
        readdirSync(`${modulesRoot}/${entry.name}`).some(
            file =>
                file.endsWith('.module.ts') &&
                !file.endsWith('.use-case.module.ts') &&
                readFileSync(
                    `${modulesRoot}/${entry.name}/${file}`,
                    'utf8'
                ).includes('@Global()')
        )
    )
    .map(entry => entry.name);

/** The folders that hold the shapes of a feature module or a kit. */
const shapeFolders = ['constants', 'dtos', 'enums', 'interfaces', 'exceptions'];

/** The directory that holds the kits. */
const kitsRoot = `${import.meta.dirname}/src/common`;

/** The import of a kit file outside the shape folders, its kit captured. */
const kitImport = new RegExp(
    `from '@common/([\\w-]+)/(?!(?:${shapeFolders.join('|')})/)`,
    'g'
);

/** The kits each kit imports outside the shape folders. */
const kitImports = new Map(
    readdirSync(kitsRoot, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(({ name }) => [
            name,
            readdirSync(`${kitsRoot}/${name}`, { recursive: true })
                .filter(file => file.endsWith('.ts'))
                .map(file =>
                    readFileSync(`${kitsRoot}/${name}/${file}`, 'utf8')
                )
                .flatMap(source => [...source.matchAll(kitImport)])
                .map(([, kit]) => kit),
        ])
);

/** Restricted globals, properties, and imports. */

/** The global number functions, refused in favor of their Number forms. */
const numberGlobalRestrictions = [
    'parseInt',
    'parseFloat',
    'isNaN',
    'isFinite',
].map(name => ({
    name,
    message: `The global ${name} is refused: call Number.${name}.`,
}));

/** The global fetch, refused in favor of HttpClient. */
const fetchGlobalRestriction = {
    name: 'fetch',
    message: 'Send a request through HttpClient of @nestjs/http-client.',
};

/** The global crypto, refused in favor of the Helper* services. */
const cryptoGlobalRestriction = {
    name: 'crypto',
    message: 'Use a Helper* service, never the global crypto.',
};

/** The process.env read, refused in favor of ConfigService. */
const processEnvRestriction = {
    object: 'process',
    property: 'env',
    message: 'Read configuration through ConfigService.',
};

/** The module paths refused, whole or by import name. */
const restrictedImportPaths = [
    {
        name: 'crypto',
        message: "Import from 'node:crypto'.",
    },
    {
        name: '@nestjs/common',
        importNames: ['forwardRef'],
        message:
            "A module cycle is refused: move the shared piece down, the orchestration into a use case, or the side effect into the owning module's queue class.",
    },
    ...['axios', '@nestjs/axios'].map(name => ({
        name,
        message: 'Send a request through HttpClient of @nestjs/http-client.',
    })),
    ...['@nestjs/event-emitter', '@nestjs/cqrs'].map(name => ({
        name,
        message:
            'Asynchronous work goes through the outbox: add an effect of the owning queue class.',
    })),
];

/** The import patterns refused in every src and test file. */
const restrictedImportPatterns = [
    {
        regex: '^@generated/prisma-client/internal(/|$)',
        message:
            'Import the Prisma client from @generated/prisma-client/client, enums, models, browser or commonInputTypes, never from internal/.',
    },
];

/** The feature module import, refused in src/common and src/app, their root module files excepted. */
const featureImportPattern = {
    regex: '^@modules/',
    message:
        'src/common and src/app import nothing from a feature module, a type included.',
};

/** The use-case module import, refused in every src and test file but those of src/router. */
const useCaseModuleImportPattern = {
    regex: '^@modules/.*\\.use-case\\.module$',
    message:
        'Only src/router/ imports a use-case module: register its controller or processor there.',
};

/** The relative import, refused in favor of a tsconfig.json path alias. */
const relativeImportPattern = {
    regex: '^\\.',
    message:
        'Import through a tsconfig.json path alias, never a relative path.',
};

/** The no-restricted-imports setting shared by src and test files. */
const restrictedImportsRule = [
    'error',
    {
        paths: restrictedImportPaths,
        patterns: [
            ...restrictedImportPatterns,
            relativeImportPattern,
            useCaseModuleImportPattern,
        ],
    },
];

/** Restrictions: the syntax no built-in rule refuses. Each is one rule of the plugin `local`, on the files it names. */

/** Every file under src/. */
const srcFiles = ['src/**/*.ts'];

/** Every file under test/. */
const testFiles = ['test/**/*.ts'];

/** Every file under src/ and test/. */
const srcAndTestFiles = [...srcFiles, ...testFiles];

/** The spec files. */
const specFiles = ['test/**/*.spec.ts'];

/** The queue classes. */
const queueClassFiles = ['src/{common,modules}/*/queues/**/*.ts'];

/** The queue health indicators. */
const queueIndicatorFiles = ['src/modules/*/indicators/*.queue.indicator.ts'];

/** The files that hold a BullMQ Queue: the queue classes, the queue bases, and the queue health indicators. */
const queueHolderFiles = [
    ...queueClassFiles,
    ...queueIndicatorFiles,
    'src/common/queue/bases/**/*.ts',
];

/** The selector of a call on this, up to four member levels deep, bind excluded. */
const thisCall =
    'CallExpression:matches([callee.object.type="ThisExpression"], [callee.object.object.type="ThisExpression"], [callee.object.object.object.type="ThisExpression"], [callee.object.object.object.object.type="ThisExpression"]):not([callee.property.name="bind"])';

/** The nodes a this-call hides behind without changing its value. */
const thisCallWrapper =
    ':matches(AwaitExpression, TSAsExpression, TSNonNullExpression, TSSatisfiesExpression, ChainExpression)';

/** The this-call a throw may carry: the repository base's `this.toException(...)` mapper, which returns the exception. */
const thisCallNotRepositoryErrorMapper = `${thisCall}:not([callee.object.type="ThisExpression"][callee.property.name="toException"])`;

/** Each parent of a this-call, with the field the call fills ('' when it is the whole child) and the call selector it refuses. */
const thisCallParents = [
    [':matches(CallExpression, NewExpression)', '.arguments'],
    [':matches(IfStatement, WhileStatement, ConditionalExpression)', '.test'],
    ['ConditionalExpression', '.consequent'],
    ['ConditionalExpression', '.alternate'],
    ['Property', '.value'],
    [
        ':matches(UnaryExpression, LogicalExpression, BinaryExpression, TemplateLiteral, SpreadElement)',
        '',
    ],
    ['MemberExpression', '.object'],
    ['ThrowStatement', '', thisCallNotRepositoryErrorMapper],
    ['ForOfStatement', '.right'],
    ['MemberExpression[computed=true]', '.property'],
];

/** The selector of a this-call used as a value, bare or through a wrapper. */
const thisCallValue = thisCallParents
    .flatMap(([parent, field, call = thisCall]) => [
        `${parent} > ${call}${field}`,
        `${parent} > ${thisCallWrapper}${field} > ${call}`,
    ])
    .join(', ');

/** The regex source that matches the names of our own exceptions and BullMQ's UnrecoverableError. */
const ownExceptionName = '/(Exception|^UnrecoverableError)$/';

/** The selector of an instanceof test against our own exception at a path. */
const instanceofOwnException = path =>
    `[${path}.operator='instanceof'][${path}.right.name=${ownExceptionName}]`;

/** The if statements whose test is one to three instanceof checks against our own exceptions. */
const guardedByOwnException = [
    `IfStatement${instanceofOwnException('test')}`,
    `IfStatement[test.operator='||']${instanceofOwnException('test.left')}${instanceofOwnException('test.right')}`,
    `IfStatement[test.operator='||'][test.left.operator='||']${instanceofOwnException('test.left.left')}${instanceofOwnException('test.left.right')}${instanceofOwnException('test.right')}`,
].join(', ');

/** The regex source that matches a context type name. */
const contextTypeName = '/^I[A-Za-z]+Context$/';

/** The selector of a parameter typed as a context. */
const contextParam = `:matches([typeAnnotation.typeAnnotation.typeName.name=${contextTypeName}], [typeAnnotation.typeAnnotation.types.0.typeName.name=${contextTypeName}])`;

/** The regex source that matches the utility types of TypeScript. */
const utilityTypeName =
    '/^(Omit|Pick|Partial|Required|Readonly|Extract|Exclude|NonNullable|ReturnType|Parameters)$/';

/** The selector of a type written by name, as a reference or in an extends or implements clause. */
const typeNamed = name =>
    `:matches(TSTypeReference[typeName.name=${name}], :matches(TSInterfaceHeritage, TSClassImplements)[expression.name=${name}])`;

/** The selector of a zod call made after another in its chain, at most two calls in between. */
const zodCallAfter = (name, earlier) => {
    const paths = ['', '.callee.object', '.callee.object.callee.object'].map(
        path => `[callee.object${path}.callee.property.name="${earlier}"]`
    );

    return `CallExpression[callee.property.name="${name}"]:matches(${paths.join(', ')})`;
};

/** The restrictions by rule name: the syntax refused, what to do instead, and the files bound, every src file where none are named. */
const restrictions = {
    'no-this-call-value': {
        selector: thisCallValue,
        message: 'Assign the this-call to a const before using its value.',
    },
    'no-undefined-return': {
        selector:
            'ReturnStatement > Identifier.argument[name="undefined"], ArrowFunctionExpression > Identifier.body[name="undefined"]',
        message: 'Return null, not undefined.',
    },
    'no-nullish-undefined': {
        selector:
            'LogicalExpression[operator="??"] > Identifier.right[name="undefined"]',
        message: 'Use a conditional spread, not ?? undefined.',
    },
    'no-undefined-branch': {
        selector:
            'ConditionalExpression > Identifier[name="undefined"]:matches(.consequent, .alternate)',
        message: 'A ternary branch is null, not undefined.',
    },
    'no-optional-nullable': {
        files: srcAndTestFiles,
        selector: `:matches(TSPropertySignature, PropertyDefinition, Identifier)[optional=true] > TSTypeAnnotation > TSUnionType > TSNullKeyword, CallExpression[callee.property.name="nullish"], ${zodCallAfter('optional', 'nullable')}, ${zodCallAfter('nullable', 'optional')}`,
        message:
            'Pick one, absent or null: `field?: Type` or `field: Type | null`, `.optional()` or `.nullable()`.',
    },
    'no-for-each': {
        files: srcAndTestFiles,
        selector: 'CallExpression[callee.property.name="forEach"]',
        message: 'Use for...of, not .forEach.',
    },
    'no-new-date': {
        selector: 'NewExpression[callee.name="Date"]',
        message: 'Use HelperDateService.',
    },
    'no-throw-error': {
        selector: 'ThrowStatement > NewExpression[callee.name="Error"]',
        message:
            'Throw a typed exception: AppUnknownException (or a subclass) outside an HTTP request, AppBaseException for one that answers a request.',
    },
    'no-unguarded-rethrow': {
        selector: `ThrowStatement[argument.type='Identifier']:not(:matches(${guardedByOwnException}) > .consequent ThrowStatement)`,
        message:
            'Rethrow a caught value only inside the if branch of an instanceof guard of our own exception (if (err instanceof AppBaseException) { throw err; }); otherwise throw new AppUnknownException(err).',
    },
    'no-awaited-catch': {
        files: srcAndTestFiles,
        selector:
            'AwaitExpression > CallExpression[callee.property.name="catch"][arguments.length=1]',
        message:
            'Handle an awaited promise with try and catch, never .catch().',
    },
    'no-module-function': {
        selector:
            'Program > FunctionDeclaration, Program > VariableDeclaration > VariableDeclarator > :matches(ArrowFunctionExpression, FunctionExpression).init',
        message:
            'No module-level function; fold it into the method or class that uses it.',
    },
    'no-module-logger': {
        selector:
            ':matches(Program, ExportNamedDeclaration) > VariableDeclaration > VariableDeclarator > NewExpression[callee.name="Logger"].init',
        message:
            'A class holds its own logger: private readonly logger = new Logger(ClassName.name).',
    },
    'tx-first': {
        selector: ':function > Identifier.params[name="tx"]:not(:first-child)',
        message: 'tx is the first parameter.',
    },
    'context-before-parameters': {
        selector: `:function > Identifier.params:not(${contextParam}):not([name="tx"]) ~ Identifier.params${contextParam}`,
        message:
            'A context parameter comes before every other parameter but tx.',
    },
    'no-plain-constructor-parameter': {
        ignores: ['src/common/*/bases/**/*.ts'],
        selector:
            'MethodDefinition[kind="constructor"] > FunctionExpression > :not(TSParameterProperty).params',
        message:
            'A constructor parameter is a parameter property: private readonly, protected readonly, or, in an exception, readonly.',
    },
    'no-asserts-signature': {
        files: srcAndTestFiles,
        selector: 'TSTypePredicate[asserts=true]',
        message:
            'An assert that narrows returns the narrowed value; a plain assert returns void.',
    },
    'no-or-throw-name': {
        files: srcAndTestFiles,
        selector:
            ':matches(MethodDefinition, TSAbstractMethodDefinition, PropertyDefinition, TSMethodSignature, TSPropertySignature)[key.name=/^(?!find(Unique|First)OrThrow$).*OrThrow$/], :matches(FunctionDeclaration, VariableDeclarator)[id.name=/^(?!find(Unique|First)OrThrow$).*OrThrow$/]',
        message:
            'The OrThrow suffix belongs to Prisma: name the method for what it returns or asserts.',
    },
    'no-utility-type': {
        ignores: ['src/**/interfaces/**/*.ts'],
        selector: `${typeNamed(utilityTypeName)}, ${typeNamed('"Record"')} > TSTypeParameterInstantiation > :first-child:not(TSStringKeyword)`,
        message:
            'A utility type stands under interfaces/ only, a Record with any key but string included: declare a named I* type there and use it here.',
    },
    'no-exported-validation-function': {
        files: ['src/**/validations/**/*.ts'],
        selector:
            'ExportNamedDeclaration > FunctionDeclaration, ExportNamedDeclaration > VariableDeclaration > VariableDeclarator > :matches(ArrowFunctionExpression, FunctionExpression).init',
        message:
            'A validation file exports zod schemas only: put the logic inside the chain.',
    },
    'no-config-import': {
        files: ['src/**/{dtos,decorators,validations}/**/*.ts'],
        selector:
            'ImportDeclaration[importKind="value"][source.value=/^@configs(\\/|$)/]',
        message:
            'A schema and a decorator are read before the configuration exists: read a constant.',
    },
    'no-request-user': {
        selector:
            'MemberExpression[property.name="user"]:matches([object.name=/^(request|req)$/], [object.callee.property.name="getRequest"])',
        message:
            'Read identity from the request store or the request context, never request.user.',
    },
    'no-request-store': {
        files: [
            'src/modules/**/*.ts',
            'src/common/*/{processors,queues}/**/*.ts',
        ],
        ignores: [
            'src/modules/*/{guards,middlewares,interceptors,use-cases}/**/*.ts',
        ],
        selector: 'ImportSpecifier[imported.name="RequestStoreService"]',
        message:
            'Take the context as a parameter: in a feature module only a guard, middleware, interceptor, or use case imports RequestStoreService, and in the kit no processor or queue class does. A param decorator reads the store through ClsServiceManager.',
    },
    'no-request-store-read': {
        files: ['src/modules/*/use-cases/**/*.ts'],
        selector:
            'MemberExpression[property.name="requestStoreService"]:not(MemberExpression[property.name="merge"] > MemberExpression)',
        message:
            'A use case reads no request store: the controller passes each context as a parameter. Its one call there is merge, for the pagination of a list.',
    },
    'no-cls-import': {
        files: [
            'src/modules/**/*.ts',
            'src/common/*/{processors,queues}/**/*.ts',
        ],
        ignores: ['src/modules/*/decorators/**/*.ts'],
        selector: 'ImportDeclaration[source.value="nestjs-cls"]',
        message:
            'In a feature module only a param decorator imports nestjs-cls, and in the kit no processor or queue class does: a guard, middleware, or interceptor injects RequestStoreService, and any other class takes the context as a parameter.',
    },
    'no-transport-type': {
        files: ['src/modules/*/services/**/*.ts'],
        selector:
            'ImportSpecifier[imported.name=/^(IRequestApp|IResponse(?!Pagination)\\w*Return)$/], ImportDeclaration[source.value="bullmq"] > ImportSpecifier[imported.name="Job"], ImportDeclaration[source.value=/\\/dtos\\/response\\//]',
        message:
            'A service knows no transport: no IRequestApp, Job, response envelope, or response DTO; the use case, controller, or processor maps them.',
    },
    'no-bare-use-guards': {
        selector: 'Decorator[expression.callee.name="UseGuards"]',
        message:
            "Mount a guard through its module's Protected decorator, never a bare @UseGuards.",
    },
    'no-bare-api-operation': {
        selector: 'Decorator[expression.callee.name="ApiOperation"]',
        message: 'Document a route through @Doc, never a bare @ApiOperation.',
    },
    'no-controller-doc-errors': {
        files: ['src/modules/*/controllers/**/*.ts'],
        selector: 'CallExpression[callee.name="DocErrors"]',
        message:
            'A controller documents no error set: the decorator that mounts the guard or the interceptor does.',
    },
    'no-node-crypto': {
        ignores: ['src/common/helper/**/*.ts'],
        selector: 'ImportDeclaration[source.value="node:crypto"]',
        message: 'Use a Helper* service, never node:crypto.',
    },
    'no-prisma-client': {
        ignores: ['src/common/database/**/*.ts'],
        selector: 'ImportSpecifier[imported.name="PrismaClient"]',
        message: 'Inject DatabaseService, never PrismaClient.',
    },
    'no-raw-query': {
        selector:
            'MemberExpression[property.name=/^(findRaw|\\$(query|execute)Raw(Unsafe)?)$/]',
        message:
            'Use the Prisma builder or one aggregateRaw pipeline, never findRaw, $queryRaw, or $executeRaw.',
    },
    'no-database-client': {
        ignores: [
            'src/{common,modules}/*/repositories/**/*.ts',
            'src/modules/*/indicators/**/*.ts',
            'src/common/database/**/*.ts',
            'src/migration/**/*.ts',
        ],
        selector:
            "MemberExpression[property.name='client'][object.type='MemberExpression'][object.property.name='databaseService']",
        message:
            'Only a repository, a seed, or a health indicator queries databaseService.client; a service or use case calls withTransaction and a repository.',
    },
    'no-prisma-transaction': {
        ignores: ['src/common/database/services/database.service.ts'],
        selector: "CallExpression[callee.property.name='$transaction']",
        message:
            'Open a transaction through DatabaseService.withTransaction, never $transaction.',
    },
    'no-with-transaction': {
        files: ['src/modules/**/*.ts'],
        ignores: ['src/modules/*/use-cases/**/*.ts'],
        selector: "CallExpression[callee.property.name='withTransaction']",
        message:
            'Only a use case opens a transaction in src/modules: call withTransaction from the use case.',
    },
    'no-cache-invalidate': {
        selector:
            "CallExpression[callee.property.name='invalidate'][callee.object.property.name='cacheService']:not(ClassDeclaration[id.name='CacheProcessor'] CallExpression, ClassDeclaration[id.name='SessionService'] MethodDefinition[key.name=/^(isLoginActive|deleteLogins)$/] CallExpression)",
        message:
            'A write invalidates a cache entry through an effect: add the invalidate effect of the cache queue class in its transaction, never call CacheService.invalidate.',
    },
    'no-cache-flush': {
        ignores: ['src/migration/bases/**/*.ts'],
        selector:
            "CallExpression[callee.property.name='flush'][callee.object.property.name='cacheService']",
        message:
            'Only the seed base flushes the cache: invalidate the keys a write changes.',
    },
    'no-queue-token': {
        files: ['src/modules/**/*.ts'],
        selector:
            "Decorator[expression.callee.name='Inject'][expression.arguments.0.type='MemberExpression'][expression.arguments.0.object.name='EnumQueueName']",
        message:
            'Inject a queue class by its class, never @Inject(<queue enum>).',
    },
    'no-queue-import': {
        ignores: queueHolderFiles,
        selector:
            'ImportDeclaration[source.value=/^(@nestjs\\/)?bullmq$/] > ImportSpecifier[imported.name=/^(InjectQueue|Queue)$/]',
        message:
            'Only a queue class, a queue base, and a queue health indicator hold a BullMQ Queue: inject the queue class.',
    },
    'no-queue-method': {
        ignores: queueHolderFiles,
        selector:
            "CallExpression[callee.object.type='MemberExpression'][callee.object.object.type='ThisExpression'][callee.object.property.name='queue']",
        message:
            'Only a queue class, a queue base, and a queue health indicator call a method of the BullMQ Queue: go through the queue class.',
    },
    'no-direct-enqueue': {
        ignores: [
            'src/common/outbox/services/**/*.ts',
            'src/common/queue/bases/**/*.ts',
        ],
        selector:
            'CallExpression[callee.property.name=/^(enqueue|getJobState)$/]',
        message:
            'Only the outbox enqueues a job and reads its state: add an effect in the transaction.',
    },
    'no-scheduler-call': {
        files: [...queueClassFiles, ...queueIndicatorFiles],
        selector:
            'CallExpression[callee.property.name=/^(upsertJobScheduler|getJobSchedulers|removeJobScheduler)$/]',
        message:
            'A queue class does not call a job scheduler method: declare its recurring jobs in schedulers().',
    },
    'no-queue-on-module-init': {
        files: queueClassFiles,
        selector: 'MethodDefinition[key.name="onModuleInit"]',
        message:
            'A queue class declares no onModuleInit: declare its recurring jobs in schedulers().',
    },
    'no-unrecoverable-error': {
        ignores: ['src/common/outbox/bases/**/*.ts'],
        selector:
            'ImportDeclaration[source.value="bullmq"] > ImportSpecifier[imported.name="UnrecoverableError"]',
        message:
            'Throw QueueUnrecoverableException: the processor base turns it into the UnrecoverableError of BullMQ.',
    },
    'no-module-root-file': {
        files: ['src/modules/*/!(*.module).ts'],
        selector: 'Program',
        message:
            "A feature module's root folder holds its module files only: move this file into the folder of its role.",
    },
    'no-mock-property': {
        files: testFiles,
        selector:
            'MemberExpression[property.name="mock"]:not([object.name="vi"])',
        message:
            'Assert through toHaveBeenCalledWith and friends, not fn.mock.*',
    },
    'no-test-class': {
        files: testFiles,
        selector: 'ClassDeclaration, ClassExpression',
        message:
            'A spec declares no class; apply the decorator to a plain object and read the metadata',
    },
    'no-spec-function': {
        files: specFiles,
        selector: 'FunctionDeclaration',
        message:
            'A spec declares no function; move it to test/<type>/helpers/ or test/helpers/',
    },
    'no-spec-function-variable': {
        files: specFiles,
        selector:
            'VariableDeclarator > :matches(ArrowFunctionExpression, FunctionExpression).init',
        message:
            'A spec stores no function in a variable; reuse data as a const, logic as a helper',
    },
    'no-spec-arrow': {
        files: specFiles,
        selector:
            ':matches(ArrowFunctionExpression, FunctionExpression):not(CallExpression[callee.name=/^(describe|it|test|beforeAll|beforeEach|afterAll|afterEach|expect)$/] > .arguments):not(CallExpression[callee.property.name=/^(fn|mock|hoisted|mockImplementation|mockImplementationOnce|only|skip|todo|each|concurrent|sequential)$/] > .arguments):not(CallExpression[callee.callee.property.name="each"] > .arguments)',
        message:
            'An arrow is allowed only as a direct argument to describe/it/test/hooks/expect/vi.fn/vi.mock/mockImplementation',
    },
    'no-should-label': {
        files: specFiles,
        selector:
            'CallExpression:matches(:has(> :function), [callee.property.name="todo"]) > :matches(Literal[value=/^should\\b/i], TemplateLiteral[quasis.0.value.raw=/^should\\b/i]).arguments:first-child',
        message:
            'A test label opens on a present-tense verb, never on should: returns, throws.',
    },
};

/** The config block of each restriction. */
const restrictionBlocks = Object.entries(restrictions).map(
    ([name, { files = srcFiles, ignores = [] }]) => ({
        name: `local/${name}`,
        files,
        ignores,
        rules: { [`local/${name}`]: 'error' },
    })
);

/** Module boundaries: the element types, file categories, and layer policies of eslint-plugin-boundaries. */

/** The element types of a feature module, most specific first. */
const featureElementTypes = [
    ['controller', 'src/modules/*/controllers/**'],
    ['processor', 'src/modules/*/processors/**'],
    ['use-case', 'src/modules/*/use-cases/**'],
    ['service', 'src/modules/*/services/**'],
    ['repository', 'src/modules/*/repositories/**'],
    ['util', 'src/modules/*/utils/**'],
    ['cache', 'src/modules/*/caches/**'],
    ['queue', 'src/modules/*/queues/**'],
    ['guard', 'src/modules/*/guards/**'],
    ['interceptor', 'src/modules/*/interceptors/**'],
    ['decorator', 'src/modules/*/decorators/**'],
    ['factory', 'src/modules/*/factories/**'],
    ['indicator', 'src/modules/*/indicators/**'],
    ['shape', `src/modules/*/{${shapeFolders}}/**`],
    ['feature', 'src/modules/*/**'],
].map(([type, pattern]) => ({
    type,
    pattern,
    partialMatch: false,
    capture: ['module'],
}));

/** The element types that hold the classes of a feature module, its utils aside. */
const featureClassTypes = [
    'controller',
    'processor',
    'use-case',
    'service',
    'repository',
    'cache',
    'queue',
    'guard',
    'interceptor',
    'decorator',
    'factory',
    'indicator',
];

/** The element types of a src/common kit, its shape folders before the rest. */
const kitElementTypes = [
    ['kit-shape', `src/common/*/{${shapeFolders}}/**`],
    ['kit', 'src/common/*/**'],
].map(([type, pattern]) => ({
    type,
    pattern,
    partialMatch: false,
    capture: ['kit'],
}));

/** Whether a kit reaches another through those imports. */
const kitReaches = (from, to, seen = new Set()) =>
    (kitImports.get(from) ?? []).some(
        kit =>
            kit === to || (!seen.has(kit) && kitReaches(kit, to, seen.add(kit)))
    );

/** One policy per kit: it imports no other kit that reaches it, so the kits form no import cycle. */
const kitCyclePolicies = [...kitImports.keys()]
    .map(kit => ({
        kit,
        above: [...kitImports.keys()].filter(
            other => other !== kit && kitReaches(other, kit)
        ),
    }))
    .filter(({ above }) => above.length > 0)
    .map(({ kit, above }) => ({
        from: { element: { captured: { kit } } },
        disallow: {
            to: {
                element: {
                    type: 'kit',
                    captured: { kit: `@(${above.join('|')})` },
                },
            },
        },
        message:
            'These two kits import each other, directly or through another kit: move the shared piece into the lower one, or the importing file into the higher one. The enums, constants, dtos, interfaces, and exceptions of any kit are free; a type import is not.',
    }));

/** The module name captured from the importing file. */
const ownModule = '{{ from.element.captured.module }}';

/** The @Global() module names joined as a match alternation. */
const globalModuleSet = globalModules.join('|');

/** The match of every module but the importing one and the names given. */
const otherModule = (...also) => `!(${[ownModule, ...also].join('|')})`;

/** The layer matrix: what each element type, file category, file path, or kit refuses to import. */
const layerPolicies = [
    {
        from: { element: { type: 'use-case' } },
        disallow: {
            to: {
                element: {
                    types: [
                        'repository',
                        'use-case',
                        'cache',
                        'controller',
                        'processor',
                    ],
                },
            },
        },
        message:
            'A use case injects services, utils, and queue classes, never a repository, a cache, another use case, a controller, or a processor.',
    },
    {
        from: { element: { type: 'service' } },
        disallow: {
            to: { element: { types: ['use-case', 'controller', 'processor'] } },
        },
        message:
            'A service never reaches a use case, a controller, or a processor.',
    },
    {
        from: { element: { type: 'service' } },
        disallow: {
            to: {
                element: {
                    types: ['repository', 'cache', 'factory', 'indicator'],
                    captured: { module: otherModule() },
                },
            },
        },
        message:
            "A service injects the repositories, caches, factories, and indicators of its own module only: call the owning module's service, or sequence the two in a use case.",
    },
    {
        from: { element: { type: 'controller' } },
        disallow: [
            {
                to: {
                    element: {
                        types: [
                            'service',
                            'repository',
                            'util',
                            'cache',
                            'queue',
                            'controller',
                            'processor',
                            'interceptor',
                            'factory',
                            'indicator',
                            'feature',
                        ],
                    },
                },
            },
            {
                to: {
                    element: {
                        type: 'use-case',
                        captured: { module: otherModule() },
                    },
                },
            },
        ],
        message:
            'A controller imports the use cases of its own feature and the constants, decorators, dtos, enums, interfaces, exceptions, and guards of any feature only.',
    },
    {
        from: { element: { types: ['repository', 'queue', 'cache'] } },
        disallow: { to: { element: { types: featureClassTypes } } },
        message:
            'A repository, a queue class, and a cache inject no class of a feature module but a util of their own: move the step into a service or a use case.',
    },
    {
        from: { file: { path: 'src/**/queues/**' } },
        disallow: { to: { file: { path: 'src/common/*/queues/**' } } },
        message:
            'A queue class injects no kit queue class: the service or use case that adds the effect injects it.',
    },
    {
        from: {
            file: {
                path: [
                    'src/modules/*/repositories/**',
                    'src/modules/*/contracts/*.database-error.contract.ts',
                ],
            },
        },
        disallow: {
            to: {
                element: { captured: { module: otherModule() } },
                file: {
                    path: [
                        'src/modules/*/exceptions/**',
                        'src/modules/*/contracts/*.database-error.contract.ts',
                    ],
                },
            },
        },
        message:
            "A repository and its database-error contract use the exceptions and error contracts of their own module and of the kit only: the other module's service checks its own entity.",
    },
    {
        from: { element: { type: 'util' } },
        disallow: [
            { to: { element: { types: [...featureClassTypes, 'util'] } } },
            { to: { file: { categories: ['module'] } } },
        ],
        message:
            'A util is pure shaping: no service, repository, cache, queue class, use case, src/modules util, controller, processor, guard, decorator, interceptor, factory, indicator, or module file.',
    },
    {
        from: {
            element: {
                types: {
                    noneOf: [
                        'controller',
                        'processor',
                        'use-case',
                        'service',
                        'repository',
                        'util',
                        'cache',
                        'queue',
                    ],
                },
            },
            file: { path: 'src/modules/*/*/**/*.ts' },
        },
        disallow: [
            {
                to: {
                    element: {
                        types: [
                            'repository',
                            'use-case',
                            'controller',
                            'processor',
                        ],
                    },
                },
            },
            { to: { file: { categories: ['module'] } } },
            {
                to: {
                    element: {
                        type: 'service',
                        captured: { module: otherModule(...globalModules) },
                    },
                },
            },
            {
                to: {
                    element: {
                        types: [
                            'cache',
                            'queue',
                            'guard',
                            'interceptor',
                            'decorator',
                            'factory',
                            'indicator',
                        ],
                        captured: { module: otherModule() },
                    },
                },
            },
        ],
        message:
            'A file outside the layers (a guard, strategy, interceptor, decorator, middleware, factory, indicator, dto, contract, and the like) imports no repository, use case, controller, processor, or module file, and from another feature module no decorator and no injectable but a service of a @Global() module: call a service, or move the type or constant into interfaces/ or constants/.',
    },
    {
        from: { element: { type: 'processor' } },
        disallow: [
            {
                to: {
                    element: {
                        types: [
                            'service',
                            'repository',
                            'util',
                            'cache',
                            'queue',
                        ],
                    },
                },
            },
            {
                to: {
                    element: {
                        type: 'use-case',
                        captured: { module: otherModule() },
                    },
                },
            },
            { to: { file: { categories: ['module'] } } },
        ],
        message:
            'A processor calls the use cases of its own feature only, never a service, a repository, a util, a cache, a queue class, or a module file.',
    },
    {
        from: {
            element: {
                type: 'service',
                captured: { module: `!(${globalModuleSet})` },
            },
        },
        disallow: {
            to: {
                element: {
                    type: 'service',
                    captured: { module: otherModule(...globalModules) },
                },
            },
        },
        message:
            'A service of a plain module injects no service of another plain module: sequence the two in a use case.',
    },
    {
        from: {
            element: {
                type: 'service',
                captured: { module: `@(${globalModuleSet})` },
            },
        },
        disallow: {
            to: {
                element: {
                    type: 'service',
                    captured: { module: otherModule() },
                },
            },
        },
        message:
            'A service of a @Global() module injects no service of another feature module: sequence the two in a use case.',
    },
    {
        from: {
            element: { type: 'service', captured: { module: 'analytic' } },
        },
        disallow: { to: { file: { path: 'src/**/queues/**' } } },
        message:
            'An analytic service injects no queue class: the use case adds the effect.',
    },
    {
        from: { element: { types: { noneOf: ['use-case'] } } },
        disallow: {
            to: {
                element: {
                    type: 'util',
                    captured: { module: otherModule() },
                },
            },
        },
        message:
            'A feature util is imported by its own module and by use cases only.',
    },
    {
        from: {
            file: { path: 'src/modules/*/use-cases/*.process-*.use-case.ts' },
        },
        disallow: {
            to: {
                element: {
                    type: 'queue',
                    captured: { module: '!(notification|activity-log)' },
                },
            },
        },
        message:
            'A process use case imports a queue class only from src/common, the notification module, and the activity-log module.',
    },
    ...kitCyclePolicies,
];

/** Rule sets the config blocks spread. */

/** The typescript-eslint recommended rules merged into one set. */
const recommendedRules = tsEslint.configs.recommended
    .map(config => config.rules)
    .filter(ruleSet => ruleSet !== undefined)
    .reduce((a, b) => ({ ...b, ...a }), {});

/** The security plugin rules, every one at error but detect-object-injection. */
const securityRules = {
    ...Object.fromEntries(
        Object.keys(security.configs.recommended.rules).map(rule => [
            rule,
            'error',
        ])
    ),
    'security/detect-object-injection': 'off',
};

/** The rules that need type information: promises and exhaustiveness. */
const typedLintRules = {
    '@typescript-eslint/no-floating-promises': 'error',
    '@typescript-eslint/no-misused-promises': 'error',
    '@typescript-eslint/await-thenable': 'error',
    '@typescript-eslint/switch-exhaustiveness-check': 'error',
};

/** The constructor modifier rules: a parameter property is `private readonly` or `protected readonly`, never public, and a never-reassigned private member is readonly; an exception's parameter is bare `readonly`, in its own block. */
const constructorModifierRules = {
    '@typescript-eslint/parameter-properties': [
        'error',
        { allow: ['private readonly', 'protected readonly'] },
    ],
    '@typescript-eslint/prefer-readonly': 'error',
};

/** The comment rules: the note, xxx, and hack markers and the JSDoc tags refused, no inline comment. */
const commentRules = {
    'no-warning-comments': [
        'error',
        {
            terms: [
                '@note',
                'note',
                'xxx',
                'hack',
                '@example',
                '@param',
                '@returns',
                '@template',
                '@throws',
                '@private',
                '@export',
                '@class',
                '@implements',
                '@constraint',
                '@remarks',
            ],
            location: 'anywhere',
        },
    ],
    'no-inline-comments': 'error',
};

/** The naming convention of every identifier kind. */
const namingConventionRules = {
    '@typescript-eslint/naming-convention': [
        'error',
        {
            selector: 'default',
            format: ['camelCase'],
            leadingUnderscore: 'allow',
        },
        {
            selector: 'variable',
            format: ['camelCase', 'PascalCase'],
            leadingUnderscore: 'allow',
        },
        { selector: 'function', format: ['camelCase', 'PascalCase'] },
        { selector: 'classProperty', format: ['camelCase', 'PascalCase'] },
        { selector: 'typeLike', format: ['PascalCase'] },
        { selector: 'interface', format: ['PascalCase'], prefix: ['I'] },
        { selector: 'enum', format: ['PascalCase'], prefix: ['Enum'] },
        { selector: 'enumMember', format: ['camelCase'] },
        { selector: 'objectLiteralProperty', format: null },
        { selector: 'typeProperty', format: null },
        { selector: 'import', format: null },
    ],
};

/** The import and statement ordering rules. */
const importOrderRules = {
    'sort-imports': [
        'error',
        {
            ignoreCase: false,
            ignoreDeclarationSort: true,
            ignoreMemberSort: false,
            memberSyntaxSortOrder: ['none', 'all', 'multiple', 'single'],
            allowSeparatedGroups: true,
        },
    ],
    'padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: 'import', next: '*' },
        { blankLine: 'never', prev: 'import', next: 'import' },
    ],
};

/** The code quality rules of src/. */
const codeQualityRules = {
    '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        {
            ignorePrimitives: { boolean: true },
            ignoreMixedLogicalExpressions: true,
            ignoreBooleanCoercion: true,
        },
    ],
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/explicit-function-return-type': [
        'error',
        {
            allowExpressions: true,
            allowTypedFunctionExpressions: true,
        },
    ],
    '@typescript-eslint/explicit-module-boundary-types': 'error',
    'prefer-const': 'error',
    'no-var': 'error',
    'no-console': 'warn',
    eqeqeq: ['error', 'always', { null: 'ignore' }],
    'no-multiple-empty-lines': ['error', { max: 1, maxEOF: 1 }],
    curly: ['error', 'all'],
};

/** The code style rules of src/ that hold no syntax selector. */
const codeStyleRules = {
    'no-restricted-properties': ['error', processEnvRestriction],
    '@typescript-eslint/member-ordering': [
        'error',
        {
            default: 'never',
            classes: [
                'signature',
                'field',
                'constructor',
                'private-method',
                'protected-method',
                'public-method',
            ],
        },
    ],
    'prefer-template': 'error',
};

/** Inline plugin: the restrictions, and the two rules no selector states. */

/** The class member node types whose leading comment the public-tag rule reads. */
const classMemberTypes = [
    'MethodDefinition',
    'PropertyDefinition',
    'TSAbstractMethodDefinition',
    'AccessorProperty',
];

/** The plugin `local`: one rule per restriction, no HTTP exception of NestJS, and no `@public` tag on a class member. */
const localPlugin = {
    rules: {
        ...Object.fromEntries(
            Object.entries(restrictions).map(
                ([name, { selector, message }]) => [
                    name,
                    {
                        meta: {
                            type: 'problem',
                            schema: [],
                            messages: { refused: message },
                        },
                        create: context => ({
                            [selector]: node => {
                                context.report({ node, messageId: 'refused' });
                            },
                        }),
                    },
                ]
            )
        ),
        'no-nest-exception': {
            meta: {
                type: 'problem',
                schema: [],
                messages: {
                    refused:
                        "Throw the module's own typed exception, never an HTTP exception of NestJS.",
                },
            },
            create: context => ({
                'NewExpression[callee.name=/Exception$/]': node => {
                    const reference = context.sourceCode
                        .getScope(node)
                        .references.find(
                            ({ identifier }) => identifier === node.callee
                        );
                    const [definition] = reference?.resolved?.defs ?? [];
                    if (
                        definition?.parent?.source?.value === '@nestjs/common'
                    ) {
                        context.report({ node, messageId: 'refused' });
                    }
                },
            }),
        },
        'no-public-tag-on-class-member': {
            meta: {
                type: 'problem',
                schema: [],
                messages: {
                    publicTag:
                        'A class member carries no @public tag: remove it, the tag applies to an export only.',
                },
            },
            create: context => {
                const { sourceCode } = context;
                const check = node => {
                    const tagged = sourceCode
                        .getCommentsBefore(node)
                        .some(
                            comment =>
                                comment.type === 'Block' &&
                                comment.value.startsWith('*') &&
                                comment.value.includes('@public')
                        );
                    if (tagged) {
                        context.report({ node, messageId: 'publicTag' });
                    }
                };

                return Object.fromEntries(
                    classMemberTypes.map(type => [type, check])
                );
            },
        },
    },
};

/** The rules src/ files and test/ files both apply. */
const sharedRules = {
    '@typescript-eslint/promise-function-async': [
        'error',
        { checkArrowFunctions: false },
    ],
    '@typescript-eslint/no-unused-vars': [
        'warn',
        {
            args: 'all',
            argsIgnorePattern: '^_',
            caughtErrors: 'all',
            caughtErrorsIgnorePattern: '^_',
            destructuredArrayIgnorePattern: '^_',
            varsIgnorePattern: '^_',
            ignoreRestSiblings: true,
        },
    ],
    'no-restricted-imports': restrictedImportsRule,
    'no-restricted-globals': [
        'error',
        ...numberGlobalRestrictions,
        fetchGlobalRestriction,
        cryptoGlobalRestriction,
    ],
    ...commentRules,
    ...namingConventionRules,
    'local/no-public-tag-on-class-member': 'error',
};

/** The language options of a typed-lint block. */
const typedLanguageOptions = {
    ecmaVersion: 'latest',
    sourceType: 'module',
    parser: tsParser,
    parserOptions: {
        project: 'tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
    },
};

/** The linter options of a typed-lint block: no inline directive, no unused directive. */
const strictLinterOptions = {
    noInlineConfig: true,
    reportUnusedDisableDirectives: 'error',
};

/** Config blocks, in override order: a later block wins for the files it matches. */

export default [
    eslintConfigPrettier,
    {
        ignores: [
            '.github/*',
            '.husky/*',
            'coverage/*',
            '.vitest/*',
            'dist/*',
            'docs/*',
            'node_modules/*',
            'src/metadata.ts',
            'src/generated/**',
            'generated/*',
            '.superpowers/*',
            '.scratch/*',
            '.claude/worktrees/*',
            'logs/*',
            'keys/*',
            '.warmup/*',
            '.nyc_output/*',
        ],
    },
    {
        name: 'ts/default',
        files: ['src/**/*.ts'],
        languageOptions: typedLanguageOptions,
        linterOptions: strictLinterOptions,
        plugins: {
            '@typescript-eslint': tsEsLintPlugin,
            local: localPlugin,
            security,
        },
        rules: {
            ...recommendedRules,
            ...codeQualityRules,
            ...typedLintRules,
            ...constructorModifierRules,
            ...securityRules,
            ...importOrderRules,
            ...codeStyleRules,
            ...sharedRules,
            'local/no-nest-exception': 'error',
        },
    },
    {
        name: 'ts/exception',
        files: ['src/**/*.exception.ts'],
        rules: {
            '@typescript-eslint/parameter-properties': [
                'error',
                { allow: ['readonly'] },
            ],
        },
    },
    ...restrictionBlocks,
    {
        name: 'ts/boundaries',
        files: ['src/**/*.ts'],
        plugins: { boundaries },
        settings: {
            'import/resolver': {
                typescript: { project: './tsconfig.json' },
            },
            'boundaries/elements': [...featureElementTypes, ...kitElementTypes],
            'boundaries/files': [
                { pattern: 'src/modules/*/*.module.ts', category: 'module' },
            ],
        },
        rules: {
            'boundaries/dependencies': [
                'error',
                {
                    default: 'allow',
                    checkInternals: true,
                    policies: layerPolicies,
                },
            ],
        },
    },
    {
        name: 'ts/common',
        files: ['src/common/**/*.ts', 'src/app/**/*.ts'],
        ignores: ['src/app/app.module.ts', 'src/common/common.module.ts'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    paths: restrictedImportPaths,
                    patterns: [
                        ...restrictedImportPatterns,
                        relativeImportPattern,
                        featureImportPattern,
                    ],
                },
            ],
        },
    },
    {
        name: 'ts/router',
        files: ['src/router/**/*.ts'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    paths: restrictedImportPaths,
                    patterns: [
                        ...restrictedImportPatterns,
                        relativeImportPattern,
                    ],
                },
            ],
        },
    },
    {
        name: 'ts/env-boundary',
        files: ['src/configs/**/*.ts', 'src/bootstrap.ts', 'src/instrument.ts'],
        rules: {
            'no-restricted-properties': 'off',
        },
    },
    {
        name: 'ts/other',
        files: ['scripts/**/*.ts', 'vitest.config.ts'],
        languageOptions: typedLanguageOptions,
        linterOptions: strictLinterOptions,
        plugins: {
            '@typescript-eslint': tsEsLintPlugin,
        },
        rules: {
            ...recommendedRules,
            ...typedLintRules,
        },
    },
    {
        name: 'ts/test',
        files: ['test/**/*.ts'],
        languageOptions: typedLanguageOptions,
        linterOptions: strictLinterOptions,
        plugins: {
            '@typescript-eslint': tsEsLintPlugin,
            local: localPlugin,
        },
        rules: {
            ...recommendedRules,
            ...typedLintRules,
            ...sharedRules,
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/ban-ts-comment': [
                'error',
                {
                    'ts-expect-error': true,
                    'ts-ignore': true,
                    'ts-nocheck': true,
                    'ts-check': false,
                },
            ],
        },
    },
];
