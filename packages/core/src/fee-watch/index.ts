export { compareFees, figuresIn, readFees, type FeeDifference, type FeeReading } from "./lines.js";
export { configuredReaders, readWithExa, readWithFirecrawl, type PageRead, type Reader } from "./readers.js";
export {
  FEE_WATCH_PARSER, feeWatchStatus, listFeeChanges, registerFeePages, reviewFeeChange, runFeeWatch,
  type FeeChange, type FeePage, type FeeWatchSummary,
} from "./watch.js";
