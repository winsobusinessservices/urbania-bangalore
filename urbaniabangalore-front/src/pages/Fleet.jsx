import { Eyebrow } from "../components/ui/Eyebrow";
import { FleetCards } from "../components/ui/FleetCards";
import { SavariBtn } from "../components/ui/SavariBtn";
import { Title } from "../components/ui/Title";
import { Wrap } from "../components/ui/Wrap";

export function Fleet() {
  return (
    <>
      <Title
        eyebrow="OUR FLEET"
        title={
          <>
            Comfort for every <em>group.</em>
          </>
        }
        copy="Choose from our premium group travel fleet."
      />
      <main className="py-[60px] bg-[#f4f1ea]">
        <Wrap>
          <FleetCards />
        </Wrap>
      </main>
    </>
  );
}
