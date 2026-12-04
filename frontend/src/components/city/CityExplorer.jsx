import { Suspense, lazy, useState } from "react";
import { LoadingState, MapFrame, Segmented } from "../ui";

const CityScene = lazy(() => import("./CityScene"));

const layers = [
  { id: "roads", label: "Roads" },
  { id: "flooded", label: "Flooded" },
  { id: "bridges", label: "Bridges" },
  { id: "houses", label: "Houses" },
  { id: "hospital", label: "Hospital" },
  { id: "river", label: "River" },
];

const viewOptions = [
  { value: "3d", label: "3D explorer" },
  { value: "png", label: "Model input (PNG)" },
];

export default function CityExplorer({ scene, taskId, imageUrl, height = 430 }) {
  const [view, setView] = useState("3d");
  const [camera, setCamera] = useState("iso");
  const [resetSignal, setResetSignal] = useState(0);
  const [visible, setVisible] = useState({
    roads: true,
    flooded: true,
    bridges: true,
    houses: true,
    hospital: true,
    river: true,
  });

  return (
    <div className="city-explorer">
      <div className="city-toolbar">
        <Segmented
          label="Map view"
          options={viewOptions}
          value={view}
          onChange={setView}
        />
        {view === "3d" ? (
          <>
            <button
              type="button"
              className="btn small"
              onClick={() => setCamera((value) => (value === "top" ? "iso" : "top"))}
            >
              {camera === "top" ? "Orbit view" : "Top view"}
            </button>
            <button
              type="button"
              className="btn small ghost"
              onClick={() => {
                setCamera("iso");
                setResetSignal((value) => value + 1);
              }}
            >
              Reset camera
            </button>
          </>
        ) : null}
      </div>

      {view === "3d" ? (
        <Suspense fallback={<LoadingState label="Loading the 3D explorer…" />}>
          <CityScene
            scene={scene}
            layers={visible}
            view={camera}
            resetSignal={resetSignal}
            height={height}
            fallbackSrc={imageUrl}
            caption={`3D explorer for ${taskId}`}
          />
        </Suspense>
      ) : (
        <MapFrame src={imageUrl} alt={`Model input for ${taskId}`} />
      )}

      {view === "3d" ? (
        <details className="layer-settings">
          <summary>Map layers</summary>
          <div className="layer-row" role="group" aria-label="3D layers">
            {layers.map((layer) => (
              <label className="layer-toggle" key={layer.id}>
                <input
                  type="checkbox"
                  checked={visible[layer.id]}
                  onChange={(event) =>
                    setVisible((previous) => ({ ...previous, [layer.id]: event.target.checked }))
                  }
                />
                <span className={`layer-swatch ${layer.id}`} aria-hidden="true" />
                {layer.label}
              </label>
            ))}
          </div>
        </details>
      ) : null}

    </div>
  );
}
