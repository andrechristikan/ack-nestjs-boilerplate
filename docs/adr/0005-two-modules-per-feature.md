# Two modules per feature, processors registered in the processor router

A feature has its feature module and its use-case module, the use-case module the leaf, and every processor is registered in the processor router.

## Considered Options

- One module per feature: `UserModule` and `WorkspaceModule` would import each other, a cycle only `forwardRef` resolves.
- Four modules per feature: two suffice once the use-case module is the leaf, and repository and processor modules add files without adding a boundary.
- The processor in its feature's use-case module: the feature module then registers its own worker, unlike a controller.
- A `<module>.processor.module.ts` per feature: one more module file for every feature with a queue.
