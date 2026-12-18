import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { Match } from "../../shared/types";
import { currency, date, Gain, Modal, number } from "../ui";

export function FifoReplay({
  matches,
  close,
}: {
  matches: Match[];
  close: () => void;
}) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (step === matches.length) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep((v) => v + 1), 1600);
    return () => clearTimeout(timer);
  }, [playing, step, matches.length]);
  const visible = matches.slice(0, step);
  const total = (key: "cost_basis" | "proceeds" | "gain") =>
    visible.reduce((sum, m) => sum + m[key], 0);
  const quantity = matches.reduce((sum, m) => sum + Number(m.quantity), 0);
  return (
    <Modal
      title={`FIFO Replay · ${matches[0].symbol}`}
      subtitle={`${number(quantity)} shares sold on ${date(matches[0].sold)}`}
      onClose={close}
      wide
    >
      <div className="replay-hero">
        <span className="eyebrow">FOLLOW THE MONEY</span>
        <h3>
          {step === 0
            ? "Start with the oldest available purchase."
            : step === matches.length
              ? "Every share matched. Every rupee explained."
              : `Purchase lot ${step} matched. Continue to the next lot.`}
        </h3>
        <p>
          Only purchases in this sale’s portfolio are used. Each step consumes a
          matching lot and allocates its fees.
        </p>
      </div>
      <div className="replay-controls">
        <button
          className="icon-button"
          aria-label="Restart replay"
          onClick={() => {
            setStep(0);
            setPlaying(false);
          }}
        >
          <RotateCcw size={18} />
        </button>
        <button
          className="button"
          disabled={!step}
          onClick={() => {
            setPlaying(false);
            setStep(step - 1);
          }}
        >
          <ChevronLeft size={16} />
          Back
        </button>
        <button
          className="button primary"
          disabled={step === matches.length}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}{" "}
          {playing ? "Pause" : "Play"}
        </button>
        <button
          className="button"
          disabled={step === matches.length}
          onClick={() => {
            setPlaying(false);
            setStep(step + 1);
          }}
        >
          Next
          <ChevronRight size={16} />
        </button>
        <span>
          {step} / {matches.length} lots
        </span>
      </div>
      <div
        className="replay-progress"
        role="progressbar"
        aria-label="Matched purchase lots"
        aria-valuemin={0}
        aria-valuemax={matches.length}
        aria-valuenow={step}
      >
        <span style={{ width: `${(step / matches.length) * 100}%` }} />
      </div>
      <div className="fifo-formula" aria-live="polite">
        <div>
          <span>Net proceeds matched</span>
          <strong>{currency(total("proceeds"))}</strong>
        </div>
        <b>−</b>
        <div>
          <span>Purchase cost matched</span>
          <strong>{currency(total("cost_basis"))}</strong>
        </div>
        <b>=</b>
        <div>
          <span>Realized gain / loss</span>
          <strong>
            <Gain value={total("gain")} />
          </strong>
        </div>
      </div>
      <div className="lot-timeline">
        {matches.map((m, i) => (
          <div
            className={`lot-item replay-lot ${i < step ? "revealed" : ""}`}
            key={m.id}
          >
            <div className="lot-number">{i + 1}</div>
            <div className="lot-content">
              <div className="lot-title">
                <b>
                  {number(Number(m.quantity))} shares from {date(m.acquired)}
                </b>
                <span className="badge">{i < step ? m.term : "Waiting"}</span>
              </div>
              <p>
                {m.quantity} × {currency(Number(m.buy_price))} +{" "}
                {currency(m.buy_fees)} purchase fees ={" "}
                <b>{currency(m.cost_basis)}</b>
              </p>
              {i < step && (
                <>
                  <p>
                    Net proceeds {currency(m.proceeds)} − cost{" "}
                    {currency(m.cost_basis)} = <Gain value={m.gain} />
                  </p>
                  <div className="lot-details">
                    <span>Sale fees {currency(m.sell_fees)}</span>
                    <span>Held {m.holding_days} days</span>
                    <span>Policy threshold {m.policy_days} days</span>
                  </div>
                  <small className="lot-id">
                    Buy lot: {m.buy_id}
                    <br />
                    Policy: {m.policy_id}
                  </small>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="fine-print">
        Amounts are the actual matched report rows, including allocated fees.
        Unsold shares remain in Holdings.
      </p>
    </Modal>
  );
}
