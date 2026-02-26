export class StatusOverlay {
  private startTime: number = 0;

  show(message: string, phase?: string, percent?: number): void {
    this.startTime = Date.now();
    console.log(
      `[StatusOverlay] ${message}${phase ? ` - ${phase}` : ""}${
        percent !== undefined ? ` (${percent}%)` : ""
      }`,
    );
  }

  update(
    message: string,
    phase?: string,
    percent?: number,
    details?: string,
  ): void {
    if (this.startTime === 0) {
      this.startTime = Date.now();
    }
    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(1);
    console.log(
      `[StatusOverlay] ${message}${phase ? ` - ${phase}` : ""}${
        percent !== undefined ? ` (${percent}%)` : ""
      }${details ? ` - ${details}` : ""} [⏱️ ${elapsed}s]`,
    );
  }

  hide(): void {
    this.startTime = 0;
  }
}
