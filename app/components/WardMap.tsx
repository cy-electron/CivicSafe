import { T } from "@/app/components/Language";
import wards from "@/lib/wards.json";
const paths = wards.map(({ name, polygons }) => ({
  name,
  d: polygons
    .flatMap((p) =>
      p.map(
        (r) =>
          r
            .map(
              ([lng, lat], i) =>
                (i ? "L" : "M") +
                Math.round((lng - 72.76) * 950) +
                " " +
                Math.round((19.28 - lat) * 1000),
            )
            .join("") + "Z",
      ),
    )
    .join(""),
}));
export default function WardMap({
  areas,
  select,
}: {
  areas: string[];
  select: (v: string) => void;
}) {
  const data = paths
    .map((p) => ({
      ...p,
      count: areas.filter((a) => a.endsWith("Ward " + p.name)).length,
    }))
    .sort((a, b) => b.count - a.count);
  const max = Math.max(1, data[0].count);
  return (
    <article>
      <h2>
        <T text={"Incidents by ward"} />
      </h2>
      <p>
        <T
          text={
            "Choose a ward to filter the register. Darker shading means more verified incidents, not measured pollution."
          }
        />
      </p>
      <div className="grid sm:grid-cols-2 gap-4 items-center">
        <svg
          viewBox="0 0 224 400"
          role="img"
          aria-label="Greater Mumbai ward boundaries"
          className="mx-auto max-h-96 w-full"
        >
          {data.map(({ name, d, count }) => (
            <path
              key={name}
              d={d}
              stroke="white"
              strokeWidth={1.2}
              fillRule="evenodd"
              fill="#1d4ed8"
              fillOpacity={count ? 0.4 + (0.6 * count) / max : 0.15}
              className="cursor-pointer hover:stroke-teal-800"
              onClick={() => select("Ward " + name)}
            >
              <title>
                <T text={"Ward"} /> {name} · {count}
              </title>
            </path>
          ))}
        </svg>
        <div className="max-h-80 overflow-auto grid grid-cols-2">
          {data.map(({ name, count }) => (
            <button
              type="button"
              key={name}
              onClick={() => select("Ward " + name)}
            >
              <T text={"Ward"} /> {name} · {count}
            </button>
          ))}
        </div>
      </div>
      <small>
        <T text={"Adapted from"} />{" "}
        <a href="https://github.com/datameet/Municipal_Spatial_Data/tree/master/Mumbai">
          DataMeet Pune
        </a>{" "}
        ·{" "}
        <a href="https://creativecommons.org/licenses/by-sa/2.5/in/">
          CC BY-SA 2.5 India
        </a>
      </small>
    </article>
  );
}
