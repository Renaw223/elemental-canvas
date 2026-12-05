import { CONFIG } from "../../config";

/** The resource spent by painting. Refills over time. */
export class Ink {
  value: number;

  constructor(
    readonly max: number = CONFIG.ink.max,
    private readonly regenPerSecond: number = CONFIG.ink.regenPerSecond,
  ) {
    this.value = max;
  }

  get fraction(): number {
    return this.value / this.max;
  }

  /** Spends the amount if there is enough. Returns false and spends nothing otherwise. */
  spend(amount: number): boolean {
    if (this.value < amount) return false;
    this.value -= amount;
    return true;
  }

  /** Takes ink away, never below zero. */
  drain(amount: number): void {
    this.value = Math.max(0, this.value - Math.max(0, amount));
  }

  /** Gives ink back, never above the maximum. */
  refill(amount: number): void {
    this.value = Math.min(this.max, this.value + Math.max(0, amount));
  }

  update(seconds: number): void {
    this.value = Math.min(this.max, this.value + this.regenPerSecond * seconds);
  }
}
