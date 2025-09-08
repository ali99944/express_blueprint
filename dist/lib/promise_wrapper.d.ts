import { Rejector, Resolver } from "../core/types/promise";
declare const promiseWrapper: <T>(fn: (resolve: Resolver<T>, reject: Rejector) => Promise<void>) => Promise<T>;
export default promiseWrapper;
