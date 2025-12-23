export class GameLoop {
  private readonly TICK_RATE = 60;
  private readonly TICK_DURATION = 1000 / this.TICK_RATE;

  private accumulator = 0;
  private lastTime = 0;
  private isRunning = false;
  private animationFrameId: number | null = null;

  private updateCallback: (deltaTime: number) => void;
  private renderCallback: (alpha: number) => void;

  constructor(
    updateCallback: (deltaTime: number) => void,
    renderCallback: (alpha: number) => void
  ) {
    this.updateCallback = updateCallback;
    this.renderCallback = renderCallback;
  }

  public start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  private loop = (currentTime: number): void => {
    if (!this.isRunning) return;

    const deltaTime = currentTime - this.lastTime;
    this.lastTime = currentTime;

    // Cap delta time to prevent spiral of death
    const cappedDelta = Math.min(deltaTime, 250);
    this.accumulator += cappedDelta;

    // Fixed timestep updates
    while (this.accumulator >= this.TICK_DURATION) {
      this.updateCallback(this.TICK_DURATION / 1000); // Convert to seconds
      this.accumulator -= this.TICK_DURATION;
    }

    // Interpolation alpha for smooth rendering
    const alpha = this.accumulator / this.TICK_DURATION;
    this.renderCallback(alpha);

    this.animationFrameId = requestAnimationFrame(this.loop);
  };
}
