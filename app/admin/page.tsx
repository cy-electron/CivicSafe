import ReviewDesk from "./ReviewDesk";
export default function Admin() {
  return (
    <ReviewDesk
      xReady={Boolean(process.env.X_ACCOUNT_ID && process.env.X_BEARER_TOKEN)}
      local={process.env.CIVIC_LOCAL === "yes"}
    />
  );
}
