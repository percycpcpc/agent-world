import os from 'node:os';

function snapshotCpuTicks() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    const times = cpu.times;
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { idle, total };
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

export class MachineMetricsSampler {
  constructor() {
    this.previousCpu = null;
  }

  sampleRam() {
    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const usedBytes = Math.max(0, totalBytes - freeBytes);
    const ramTotalMb = round1(totalBytes / (1024 * 1024));
    const ramUsedMb = round1(usedBytes / (1024 * 1024));
    const ramPercent =
      totalBytes > 0 ? Math.min(100, Math.max(0, round1((usedBytes / totalBytes) * 100))) : 0;

    return {
      ramUsedMb,
      ramTotalMb,
      ramPercent,
    };
  }

  async sampleCpuPercent() {
    if (!this.previousCpu) {
      const start = snapshotCpuTicks();
      await new Promise((resolve) => setTimeout(resolve, 250));
      const end = snapshotCpuTicks();
      this.previousCpu = end;
      return this.#computeDelta(start, end);
    }

    const current = snapshotCpuTicks();
    const percent = this.#computeDelta(this.previousCpu, current);
    this.previousCpu = current;
    return percent;
  }

  #computeDelta(prev, next) {
    const totalDelta = next.total - prev.total;
    const idleDelta = next.idle - prev.idle;
    if (totalDelta <= 0) {
      return 0;
    }
    const busyRatio = (totalDelta - idleDelta) / totalDelta;
    return Math.min(100, Math.max(0, round1(busyRatio * 100)));
  }

  async sample() {
    const cpuPercent = await this.sampleCpuPercent();
    const ram = this.sampleRam();
    return {
      cpuPercent,
      ...ram,
    };
  }
}
