import ReviewDesk from "./ReviewDesk";
export const dynamic = "force-dynamic";
export default function Admin() {
  return (
    <ReviewDesk
      intake={process.env.PILOT_INTAKE === "open"}
      passwordLogin={
        process.env.CIVIC_REVIEWER_PASSWORD_LOGIN === "yes" &&
        process.env.CIVIC_LOCAL !== "yes"
      }
      xReady={Boolean(process.env.X_ACCOUNT_ID && process.env.X_BEARER_TOKEN)}
      local={process.env.CIVIC_LOCAL === "yes"}
    />
  );
}
