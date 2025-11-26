import { InstrumentsManager } from "./instruments/InstrumentsManager";
import { MyScene } from "./MyScene";

type historyRecord = {
  indices: number[];
  oldLabels: number[];
  newLabels: number[];
};

export class HistoryHolder {
  history: historyRecord[] = [];
  myScene: MyScene;
  currentCount = 0;
  maxSize = 100;
  instruments: InstrumentsManager;

  constructor(myScene: MyScene, instruments: InstrumentsManager) {
    this.myScene = myScene;
    this.instruments = instruments;

    const undoButton = document.getElementById("undo") as HTMLElement;
    undoButton.addEventListener("click", () => this.goBack());

    const redoButton = document.getElementById("redo") as HTMLElement;
    redoButton.addEventListener("click", () => this.goNext());
  }

  addRecord(indices: number[], oldLabels: number[], newLabels: number[]) {
    if (this.currentCount < this.history.length) {
      this.history.splice(this.currentCount);
    }

    this.history.push({
      indices: indices,
      oldLabels: oldLabels,
      newLabels: newLabels,
    });

    if (this.history.length > this.maxSize) {
      this.history.shift();
    } else {
      this.currentCount += 1;
    }
  }

  _setHistory(indices: number[], labels: number[]) {
    for (let i = 0; i < indices.length; i++) {
      this.myScene.updatePointsLabels([indices[i]], labels[i]);
      const oldLabels = this.instruments.getOldLabels();
      if (!oldLabels)
        throw new Error("OldLabels are not initialized!");
      oldLabels[indices[i]] = labels[i];
    }
  }

  goBack() {
    if (this.currentCount < 1) {
      return;
    }
    const idx = this.currentCount - 1;
    const indices = this.history[idx].indices;
    const labels = this.history[idx].oldLabels;
    this._setHistory(indices, labels);
    this.currentCount -= 1;
  }

  goNext() {
    if (this.currentCount >= this.history.length) {
      return;
    }
    this.currentCount += 1;
    const idx = this.currentCount - 1;
    const indices = this.history[idx].indices;
    const labels = this.history[idx].newLabels;
    this._setHistory(indices, labels);
  }
}
