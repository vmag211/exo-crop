// Candidate rotations per region. Pure, no I/O. Ports pipeline/rotation/catalog.py (the North Carolina
// Piedmont, where the alternatives are derived from the current rotation, and Choluteca) and adds a
// fixed catalog for each other region.
//
// A candidate says what the rotation is (`years`, the crops planted in each year of the cycle, and
// `sequence`, the same in field order for the season bars) and, in plain words for a grower, why it
// might help and what to check. Copy rules: "your field", concrete, honest about what the crop facts
// table does not know. Every `checkLocally` line names a local contact; every claim with a number
// either comes from a cited crop-facts page or says it is an estimate.

import type { Region } from "../../regions";
import { ASSUMED, CONTACT } from "./assumed";
import { crop } from "./cropFacts";
import {
  FALLOW_YEAR,
  displayOf,
  isPerennial,
  isWinter,
  rotationName,
  sameCycle,
  sequenceToYears,
  yearsToSequence,
  type Years,
} from "./years";

export type Candidate = {
  id: string;
  name: string;
  sequence: string[];
  years: string[][];
  summary: string;
  hypothesis: string;
  benefits: string[];
  gaps: string[];
  checkLocally: string[];
};

type Parts = {
  id: string;
  years: Years;
  summary: string;
  hypothesis: string;
  benefits?: string[];
  gaps?: string[];
  check?: string[];
  /** Give these when the rotation's title or field order is not what the generic naming would write. */
  name?: string;
  sequence?: string[];
};

function rot(region: Region, p: Parts): Candidate {
  return {
    id: p.id,
    name: p.name ?? rotationName(p.years, region),
    sequence: p.sequence ?? yearsToSequence(p.years, region),
    years: p.years.map((y) => [...y]),
    summary: p.summary,
    hypothesis: p.hypothesis,
    benefits: [...(p.benefits ?? [])],
    gaps: [...(p.gaps ?? [])],
    checkLocally: [...(p.check ?? [])],
  };
}

const RYE_N =
  "Rye holds 25-50 lb of leftover nitrogen per acre over winter that would otherwise leach (SARE).";
const EQIP = "Ask NRCS about EQIP cost-share for cover crops.";

// ---------------------------------------------------------------------------------------- Piedmont

/** Add a cover crop in every year whose fall is free (no winter crop or perennial planted that year). */
function addWinterCover(years: Years, pick: (next: string[]) => string | null): Years {
  const out = years.map((y) => [...y]);
  const n = out.length;
  out.forEach((yr, i) => {
    if (yr.some((k) => isWinter(k) || isPerennial(k))) return;
    const next = out[(i + 1) % n];
    if (next.some(isPerennial)) return;
    const cover = pick(next);
    if (cover) yr.push(cover);
  });
  return out;
}

const withoutCovers = (years: Years): Years => years.map((y) => y.filter((k) => crop(k).kind !== "cover"));

function piedmontCandidates(current: Years, region: Region): Candidate[] {
  const cashRaw = withoutCovers(current).filter((y) => y.length > 0);
  const cashSeq: Years = cashRaw.length > 0 ? cashRaw : [["corn"], ["soybean"]];
  const allPerennial = cashSeq.every((y) => y.every(isPerennial));
  const base: Years = allPerennial ? [["corn"], ["soybean"]] : cashSeq;
  const hasCorn = base.some((y) => y.includes("corn"));
  const out: Candidate[] = [];

  // 1. Add cereal rye after every summer crop.
  out.push(
    rot(region, {
      id: "rye-cover",
      years: addWinterCover(base, () => "cereal-rye"),
      summary: allPerennial
        ? "Move to row crops (corn → soybean) and keep the soil covered with cereal rye over winter."
        : "Keep your crops and add a cereal rye cover over winter.",
      hypothesis:
        "A winter-hardy grass cover cuts bare months, erosion and nitrate loss without changing the cash crops.",
      benefits: ["No change to the cash crops you already sell.", RYE_N],
      gaps: ["How much rye biomass your field grows depends on the planting date after harvest."],
      check: [
        "Kill rye at least 10 days before planting corn (armyworm and nitrogen tie-up), and 3-4 weeks before small-seeded crops.",
        EQIP,
      ],
    }),
  );

  // 2. Legume before corn (crimson clover), rye before everything else.
  const clover = addWinterCover(base, (next) => {
    const first = next[0];
    const hungry = first !== undefined && ["medium", "high"].includes(crop(first).nitrogenDemand);
    return next.includes("corn") || (!hasCorn && hungry) ? "crimson-clover" : "cereal-rye";
  });
  if (clover.some((y) => y.includes("crimson-clover"))) {
    const before = hasCorn ? "corn" : "the hungriest crop";
    let name = rotationName(withoutCovers(clover), region).replace(/ every year$/, "");
    name += ` + crimson clover before ${before}`;
    if (clover.some((y) => y.includes("cereal-rye"))) name += ", cereal rye before the rest";
    out.push(
      rot(region, {
        id: "clover-before-corn",
        years: clover,
        name,
        summary: "Crimson clover over the winter before corn, cereal rye before the other crops.",
        hypothesis:
          "A legume before the hungriest crop replaces part of the corn nitrogen bill and still covers the soil all winter.",
        benefits: [
          "Crimson clover can supply 70-150 lb N per acre to the next corn crop in Southern systems (SARE).",
          "Flowers in April feed pollinators and beneficial insects.",
        ],
        gaps: [
          "Clover nitrogen varies a lot with planting date and termination stage: up to 50 lb/acre less if killed early.",
        ],
        check: [
          "Clover needs seeding 6-8 weeks before first frost: after a soybean harvest that is often too late, so ask about an earlier-maturing soybean or overseeding.",
          "Terminate at late bloom for the most nitrogen, then wait 2-3 weeks before planting corn (seedling diseases).",
          "Clover hosts corn earworm and tarnished plant bug: scout the following crop.",
        ],
      }),
    );
  }

  // 3. Corn → wheat / double-crop soybean.
  const cwd: Years = [["corn", "wheat"], ["soybean-dc"]];
  if (!sameCycle(cwd, current)) {
    out.push(
      rot(region, {
        id: "corn-wheat-dcsoy",
        years: cwd,
        summary:
          "Three crops in two years: corn, then winter wheat, then double-crop soybean right after wheat harvest.",
        hypothesis:
          "Winter wheat covers the soil through the wet season and adds a third cash crop, at the cost of more water use and a tight June planting window.",
        benefits: ["Three harvests in two years.", "Your field is green over the first winter."],
        gaps: ["Double-crop soybean yields depend heavily on June rain at planting."],
        check: [
          "Corn residue carries the head-scab fungus: choose scab-resistant wheat varieties.",
          "Manage wheat stubble for Hessian fly; plant wheat on or after the NC planting-map date.",
          "Check that your planter can no-till soybeans into wheat straw in June.",
        ],
      }),
    );
  }

  // 4. Swap corn (or the thirstiest summer crop) for grain sorghum.
  if (!base.some((y) => y.includes("sorghum"))) {
    const thirst = (k: string) => (crop(k).waterNeedMm[0] + crop(k).waterNeedMm[1]) / 2;
    let target: string | null = hasCorn ? "corn" : null;
    if (!target) {
      for (const k of base.flat()) {
        if (crop(k).kind === "cash" && !isWinter(k) && (target === null || thirst(k) > thirst(target))) target = k;
      }
    }
    if (target) {
      const swapped = base.map((y) => y.map((k) => (k === target ? "sorghum" : k)));
      if (!sameCycle(swapped, current)) {
        out.push(
          rot(region, {
            id: "sorghum-swap",
            years: swapped,
            summary: `Grow grain sorghum instead of ${displayOf(target, region)}: it uses less water and handles heat and dry spells better.`,
            hypothesis:
              "A drought- and heat-tolerant grass in place of the most water-hungry crop lowers dry-spell risk in the hottest months.",
            benefits: [
              "Sorghum can pause through a dry spell and recover when rain returns.",
              "Deep roots (to about 2 m, FAO-56) reach water corn cannot.",
            ],
            gaps: ["The NC sorghum market is thinner than corn; local prices are not in our data yet."],
            check: [
              "Find a buyer first: ask local feed mills about sorghum contracts and price versus corn.",
              "Scout for sugarcane aphid from boot stage; anthracnose is the main NC disease.",
            ],
          }),
        );
      }
    }
  }

  // 5. Perennial hay break: three years of fescue/orchardgrass hay, then the current cash rotation
  //    (not offered when the rotation already has a hay stand in it).
  if (!allPerennial && !base.some((y) => y.some(isPerennial))) {
    out.push(
      rot(region, {
        id: "hay-break",
        years: [["hay"], ["hay"], ["hay"], ...base.map((y) => [...y])],
        summary: "Three years of tall fescue / orchardgrass hay, then back to your cash crops.",
        hypothesis:
          "A multi-year perennial sod builds organic matter fastest, stops erosion and breaks annual pest and weed cycles.",
        benefits: [
          "Year-round cover with no tillage for three years.",
          "Hay can be sold locally or fed to your own livestock.",
        ],
        gaps: ["Hay income depends on a local buyer or your own livestock; establishment costs are not modelled."],
        check: [
          "Use novel-endophyte tall fescue if livestock will eat it (fescue toxicosis).",
          "Plan how to terminate the sod and control grubs and wireworms before the first corn crop.",
        ],
      }),
    );
  }
  // When there are more alternatives than a card list holds, the cover-crop variants go first: they are the
  // closest to each other, and the forage option (hay) is the only one the forage priority can favour.
  const order = ["rye-cover", "corn-wheat-dcsoy", "sorghum-swap", "hay-break", "clover-before-corn"];
  return out.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

// ---------------------------------------------------------------------------- Honduras and the tropics

const DRY_SEASON_NOTE =
  "Ask a local agronomist whether it holds up through your dry season before you plant it on the whole plot.";

function choluteca(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "maize-alone",
      years: [["maize"]],
      name: "Maize alone",
      summary: "One primera maize crop a year, field left bare in the dry season.",
      hypothesis: "The common baseline in southern Honduras.",
      benefits: ["Food for the household and a known market.", "No new seed or skills needed."],
      gaps: ["Bare soil through the dry season leaves the plot open to the first heavy rains in May."],
      check: ["Keep stover on the field instead of burning it.", `Ask ${contact} about drought-tolerant maize varieties.`],
    }),
    rot(region, {
      id: "maize-mucuna",
      years: [["maize", "velvet-bean"]],
      summary:
        "Maize with velvet bean (mucuna) sown into it mid-season, left as a mulch through the dry season.",
      hypothesis:
        "A vigorous tropical legume adds nitrogen and a thick mulch that holds soil and moisture; in northern Honduras this 'abonera' system about doubled maize yields.",
      benefits: [
        "Continuous maize-mucuna fields in northern Honduras had higher organic matter, infiltration and porosity.",
        "The mulch smothers weeds and cuts weeding labour.",
        "The abonera system was more profitable and less variable than the bush-fallow system (CIMMYT).",
      ],
      gaps: [
        "The evidence comes from the humid Atlantic coast (Atlántida); Choluteca is far drier, so mucuna may grow less and the benefit may be smaller.",
        "Adoption later declined in parts of Atlántida as land use changed.",
      ],
      check: [
        `Ask ${contact} whether mucuna survives the Choluteca dry season.`,
        "Mucuna seed contains L-dopa: do not eat or feed it without processing.",
        "Relay-sow after maize flowering so the vine does not smother the maize.",
      ],
    }),
    rot(region, {
      id: "sorghum",
      years: [["sorghum"]],
      name: "Sorghum (maicillo)",
      summary:
        "Grow sorghum (maicillo) instead of maize: it tolerates the canicula dry spell and heat far better.",
      hypothesis:
        "In the dry corridor the mid-summer dry spell often hits maize flowering; sorghum can pause and recover.",
      benefits: [
        "Sorghum handles heat and dry spells better than maize.",
        "Grain is used for food (tortillas) and animal feed.",
      ],
      gaps: ["Household preference for maize tortillas and local sorghum prices are not in our data."],
      check: [`Ask ${contact} about improved sorghum varieties for the dry corridor and bird damage at grain fill.`],
    }),
  ];
}

function tropics(region: Region): Candidate[] {
  const contact = CONTACT[region];
  const regionWord = region === "dry-corridor" ? "dry corridor" : "tropics";
  return [
    rot(region, {
      id: "maize-alone",
      years: [["maize"]],
      name: "Maize every year",
      summary: "One maize crop a year in the main rains, field left bare in the dry season.",
      hypothesis: "The common baseline for smallholders: a staple grain with a known market.",
      benefits: ["Food for the household and a known market.", "No new seed or skills needed."],
      gaps: ["Bare soil through the dry season leaves the plot open to the first heavy rains."],
      check: [`Ask ${contact} about drought-tolerant maize varieties.`, "Keep stover on the field instead of burning it."],
    }),
    rot(region, {
      id: "maize-mucuna",
      years: [["maize", "velvet-bean"]],
      summary: "Maize with velvet bean (mucuna) sown into it mid-season, left as a mulch through the dry season.",
      hypothesis:
        "A vigorous tropical legume adds nitrogen and a thick mulch that holds soil and moisture; in northern Honduras this 'abonera' system about doubled maize yields.",
      benefits: [
        "Continuous maize-mucuna fields in northern Honduras had higher organic matter, infiltration and porosity.",
        "The mulch smothers weeds and cuts weeding labour.",
      ],
      gaps: [
        "The evidence comes from the humid Atlantic coast of Honduras; a drier or different climate may grow less mucuna and gain less.",
      ],
      check: [
        `Ask ${contact} whether mucuna survives your dry season.`,
        "Mucuna seed contains L-dopa: do not eat or feed it without processing.",
        "Relay-sow after maize flowering so the vine does not smother the maize.",
      ],
    }),
    rot(region, {
      id: "maize-beans",
      years: [["maize", "beans"]],
      name: "Maize (primera) → Beans (postrera)",
      sequence: ["maize (primera)", "beans (postrera)"],
      summary: "Maize in the first rains, then beans in the second rains, on the same plot every year.",
      hypothesis:
        "Beans fix some nitrogen and use the second rainy season, giving a second harvest and food for the household.",
      benefits: [
        "A second crop in the same year: beans are a staple and sell in local markets.",
        "Beans fix some nitrogen, so the next maize needs a little less fertilizer.",
      ],
      gaps: [
        `Beans in the second rains depend on September-October rain: in a dry year they can fail.`,
        "The bean pests listed in our table (bean golden mosaic virus, web blight in wet years) are general regional knowledge.",
      ],
      check: [
        `Ask ${contact} which bean varieties suit your second rains and how to manage whitefly and web blight.`,
      ],
    }),
    rot(region, {
      id: "sorghum-maize",
      years: [["sorghum"], ["maize"]],
      name: "Sorghum (maicillo) → Maize",
      summary: `Alternate sorghum and maize: sorghum rides out the mid-summer dry spell, maize follows it.`,
      hypothesis:
        "Switching crops breaks maize pest cycles and spreads the dry-spell risk over two crops that handle it differently.",
      benefits: [
        "Sorghum handles heat and dry spells better than maize.",
        "Grain from both is used for food (tortillas) and animal feed.",
      ],
      gaps: [`Household preference for maize and local sorghum prices in the ${regionWord} are not in our data.`],
      check: [`Ask ${contact} about improved sorghum varieties and bird damage at grain fill.`],
    }),
    rot(region, {
      id: "maize-beans-mucuna",
      years: [["maize", "velvet-bean"], ["beans"]],
      name: "Maize + velvet bean → Beans",
      summary: "Year one maize with a velvet bean mulch, year two beans in the second rains.",
      hypothesis:
        "The mulch protects and feeds the soil after maize; beans then use it before the next maize, so the plot is rarely bare.",
      benefits: [
        "More months of living cover than maize alone.",
        "Velvet bean and beans both fix nitrogen for the maize that follows.",
      ],
      gaps: [
        "This exact sequence is our own combination of two documented practices, not a trial result.",
        "The velvet bean evidence comes from the humid Atlantic coast of Honduras.",
      ],
      check: [`Ask ${contact} whether beans planted into a mucuna mulch work in your area.`, DRY_SEASON_NOTE],
    }),
  ];
}

// ------------------------------------------------------------------------------------------ US regions

function cornbelt(region: Region, current: Years): Candidate[] {
  const contact = CONTACT[region];
  const out: Candidate[] = [
    rot(region, {
      id: "corn-soy",
      years: [["corn"], ["soybean"]],
      summary: "Corn one year, soybean the next: the usual Corn Belt rotation.",
      hypothesis:
        "Soybean fixes some nitrogen for the corn after it, and switching crops breaks corn rootworm and residue-borne disease cycles.",
      benefits: [
        "Corn after soybean usually needs less fertilizer nitrogen than corn after corn.",
        "Switching crops breaks rootworm and leaf-disease cycles.",
      ],
      gaps: ["Your soil is bare from soybean harvest in the fall until planting in May."],
      check: [`Ask ${contact} for the nitrogen credit to use after soybean in your county.`],
    }),
    rot(region, {
      id: "corn-soy-rye",
      years: [
        ["corn", "cereal-rye"],
        ["soybean", "cereal-rye"],
      ],
      summary: "Keep corn and soybean and sow cereal rye after every harvest.",
      hypothesis:
        "A winter-hardy grass cover cuts bare months, erosion and nitrate loss without changing the cash crops.",
      benefits: ["No change to the cash crops you already sell.", RYE_N],
      gaps: [
        "Rye sown after corn in late October grows little before winter: how much cover you get depends on how early you can seed it.",
      ],
      check: [
        "Kill rye at least 10 days before planting corn (armyworm and nitrogen tie-up).",
        `Ask ${contact} about termination timing ahead of soybean, and ${EQIP.charAt(0).toLowerCase()}${EQIP.slice(1)}`,
      ],
    }),
    rot(region, {
      id: "corn-soy-wheat-clover",
      years: [["corn"], ["soybean", "wheat"], ["red-clover"]],
      name: "Corn → Soybean → Wheat + red clover",
      sequence: ["corn", "soybean", "wheat", "red clover"],
      summary:
        "A third crop, winter wheat, and a red clover cover after it that gives nitrogen to the corn that follows.",
      hypothesis:
        "Three crops in three years keep your field green for most of the year, and the clover after wheat supplies nitrogen for corn.",
      benefits: [
        "Red clover can supply about 70-150 lb N per acre to the next crop, and SARE uses a first-year credit of 90 lb N per acre for corn (SARE).",
        "A small grain breaks corn and soybean pest and weed cycles.",
      ],
      gaps: [
        "Winter wheat is a minor crop in much of the Corn Belt: check that you have a buyer and the equipment.",
        "Crimson clover often winterkills in the colder north, so red clover is used here.",
      ],
      check: [
        `Ask ${contact} which wheat varieties and seeding dates suit your county, and whether to frost-seed or drill the clover.`,
        "Kill red clover completely before soybean: bud blight can pass to soybean through volunteer clover.",
      ],
    }),
  ];
  // Continuous corn is only worth listing when it is what the field grows now: it becomes the current card.
  if (sameCycle(current, [["corn"]])) {
    out.push(
      rot(region, {
        id: "corn-continuous",
        years: [["corn"]],
        name: "Corn every year",
        summary: "Corn every year.",
        hypothesis: "One crop and one set of equipment, at the cost of rootworm and disease build-up.",
        benefits: ["One crop to manage, with equipment and a market you already know."],
        gaps: ["Corn after corn usually needs more nitrogen and gives up some yield compared with corn after soybean."],
        check: [`Ask ${contact} about rootworm and residue management in continuous corn.`],
      }),
    );
  }
  return out;
}

function plains(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "wheat-continuous",
      years: [["wheat"]],
      name: "Wheat every year",
      summary: "Winter wheat every year: the common dryland system on the Great Plains.",
      hypothesis:
        "One crop, one set of equipment and one market, at the cost of weed and disease build-up and a bare summer.",
      benefits: ["One crop to manage, with equipment and a market you already know."],
      gaps: [
        "Volunteer wheat over the summer carries diseases such as wheat streak mosaic from one crop to the next.",
        "Your soil is bare from harvest in June until the new crop is established in the fall.",
      ],
      check: [`Ask ${contact} about volunteer wheat control and variety choice for your county.`],
    }),
    rot(region, {
      id: "wheat-sorghum-fallow",
      years: [[], ["sorghum"], ["wheat"]],
      name: "Wheat → Grain sorghum → Fallow",
      sequence: ["wheat", FALLOW_YEAR, "grain sorghum", FALLOW_YEAR],
      summary: "Wheat, a fallow season, grain sorghum, then fallow again: two crops in three years on dryland.",
      hypothesis:
        "Skipping a season stores soil water for the next crop, and sorghum handles heat and dry spells better than wheat or corn.",
      benefits: [
        "Grain sorghum roots reach about 2 m (FAO-56) and the crop can pause through a dry spell and recover.",
        "A second kind of crop breaks wheat disease and weed cycles.",
      ],
      gaps: [
        "Fallow leaves your soil bare for long stretches, which raises wind and water erosion and stores only part of the rain as usable soil water.",
      ],
      check: [
        `Ask ${contact} about no-till fallow and residue cover to hold the soil, and about sorghum herbicides and sugarcane aphid.`,
      ],
    }),
    rot(region, {
      id: "wheat-sorghum-soybean",
      years: [[], ["sorghum"], ["soybean", "wheat"]],
      name: "Wheat → Grain sorghum → Soybean",
      sequence: ["wheat", FALLOW_YEAR, "grain sorghum", "soybean"],
      summary:
        "Three crops in three years: wheat, grain sorghum, then soybean. Only practical in the wetter east of the Plains.",
      hypothesis:
        "A crop in every season keeps the field covered more of the year and spreads market and weather risk over three crops.",
      benefits: [
        "Soybean fixes some nitrogen for the wheat that follows it.",
        "A different crop every year breaks wheat disease and weed cycles.",
      ],
      gaps: [
        "Soybean and sorghum need more rain than wheat: in the drier west this rotation can fail in a dry year.",
      ],
      check: [`Ask ${contact} whether your county has enough rain for soybean and the right sorghum hybrids.`],
    }),
    rot(region, {
      id: "wheat-vetch",
      years: [["wheat"], ["hairy-vetch"]],
      name: "Wheat + hairy vetch cover in the fallow year",
      sequence: ["wheat", "hairy vetch"],
      summary: "Wheat, then a legume cover through the fallow year instead of bare soil.",
      hypothesis:
        "A winter-hardy legume holds the soil and adds nitrogen, but it uses soil water that the next wheat crop may need.",
      benefits: [
        "Hairy vetch can replace up to about 100 lb of nitrogen per acre for the next crop (SARE).",
        "The soil is covered through the fallow year instead of bare.",
      ],
      gaps: [
        "In dryland wheat a cover crop uses soil water that the next wheat crop would have used, so it can cost yield in a dry year.",
      ],
      check: [
        `Ask ${contact} whether a cover in the fallow period pays in your county, and when to terminate vetch before soil water runs short.`,
      ],
    }),
  ];
}

function delta(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "soy-rice",
      years: [["soybean"], ["rice"]],
      summary: "Soybean one year, flooded rice the next.",
      hypothesis:
        "Rice after soybean breaks weedy-rice and disease cycles, and soybean gets a break from its own pests.",
      benefits: [
        "Soybean fixes nitrogen, so the rice after it needs a little less fertilizer than rice after rice.",
        "Rice holds water on the field, which stops erosion in the growing season.",
      ],
      gaps: [
        "Rice needs standing water: FAO puts irrigated rice at 900-2,250 mm a season in total, far more than soybean.",
        "Flooded rice also emits methane, which the scores do not count.",
        "Rice only pays near a mill and with irrigation water you can count on.",
      ],
      check: [`Ask ${contact} about water supply, levee and drainage needs, and your nearest rice mill.`],
    }),
    rot(region, {
      id: "soy-corn",
      years: [["soybean"], ["corn"]],
      summary: "Soybean one year, corn the next.",
      hypothesis: "Corn after soybean needs less nitrogen, and switching crops breaks soybean cyst and corn disease cycles.",
      benefits: [
        "Corn after soybean usually needs less fertilizer nitrogen.",
        "Corn comes off in August, which leaves time to sow a cover crop before winter.",
      ],
      gaps: ["Corn in the Delta is usually irrigated: check that your water supply covers it."],
      check: [`Ask ${contact} about irrigation scheduling for corn and hybrids that suit your soil.`],
    }),
    rot(region, {
      id: "cotton-soy",
      years: [["cotton"], ["soybean"]],
      summary: "Cotton one year, soybean the next.",
      hypothesis: "A different crop every year breaks cotton weed and insect cycles.",
      benefits: ["A different crop every year breaks cotton weed and insect cycles."],
      gaps: [
        "Cotton leaves the soil bare from picking in October until planting in May.",
        "Cotton only pays within reach of a gin.",
      ],
      check: [`Ask ${contact} about nematode sampling and herbicide-resistant pigweed, which cotton and soybean share.`],
    }),
    rot(region, {
      id: "soy-rye",
      years: [["soybean", "cereal-rye"]],
      name: "Soybean + cereal rye cover",
      summary: "Keep soybean and sow cereal rye every fall.",
      hypothesis:
        "A winter-hardy grass cover cuts bare months, erosion and nitrate loss without changing the cash crop.",
      benefits: ["No change to the cash crop you already sell.", RYE_N],
      gaps: [
        "Soybean after soybean has yielded about 4-5 bu/acre less than soybean after corn in NC State long-term studies; the Delta effect is not in our data.",
      ],
      check: ["Kill rye 3-4 weeks before planting soybean in a wet spring.", `Ask ${contact} about cover-crop cost-share.`],
    }),
  ];
}

function california(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "silage-wheat-forage",
      years: [["wheat-forage", "corn-silage"]],
      name: "Irrigated corn silage + winter wheat forage",
      sequence: ["winter wheat forage", "corn silage"],
      summary:
        "Two forage crops a year on irrigated ground: winter wheat cut in spring, then corn silage.",
      hypothesis:
        "Winter wheat covers your soil from November to March and is cut before the corn silage goes in, so the field is rarely bare.",
      benefits: [
        "Winter wheat holds the soil through the rainy months.",
        "Two harvests a year for a dairy or feed buyer.",
      ],
      gaps: [
        "Both crops are chopped and removed, so little residue returns to the soil: manure or compost matters.",
        "This assumes irrigation for both crops: summer rain is near zero.",
      ],
      check: [`Ask ${contact} about water allocation, nitrate reporting and silage buyers near you.`],
    }),
    rot(region, {
      id: "alfalfa-corn",
      years: [["alfalfa"], ["alfalfa"], ["alfalfa"], ["corn"]],
      name: "Alfalfa (3 years) → Corn",
      summary: "Three years of irrigated alfalfa hay, then corn, then back to alfalfa.",
      hypothesis:
        "A deep-rooted perennial legume builds soil, leaves nitrogen for the corn after it and breaks annual-crop weed and pest cycles.",
      benefits: [
        "Alfalfa leaves nitrogen for the corn that follows (our estimate: roughly 80-150 lb per acre).",
        "Year-round cover with no tillage for three years.",
      ],
      gaps: [
        "Alfalfa is the thirstiest crop in the table (FAO: 800-1,600 mm a season) and needs dependable irrigation.",
        "Alfalfa only pays with a hay or dairy buyer nearby.",
      ],
      check: [`Ask ${contact} about alfalfa stand life, irrigation needs and hay markets in your area.`],
    }),
    rot(region, {
      id: "sorghum-wheat",
      years: [["sorghum", "wheat"]],
      name: "Grain sorghum → Wheat",
      sequence: ["grain sorghum", "wheat"],
      summary: "Irrigated grain sorghum in summer, winter wheat after it: two crops a year with less water than corn.",
      hypothesis:
        "Sorghum needs less water than corn (FAO: 450-650 mm against 500-800 mm), and winter wheat covers your soil through the rainy months.",
      benefits: [
        "Sorghum needs less irrigation water than corn (FAO).",
        "Winter wheat holds the soil through the rainy months.",
      ],
      gaps: [
        "The Central Valley sorghum market is thin: local prices and buyers are not in our data.",
        "The sorghum window comes from the Plains: the USDA handbook has no California row for it.",
      ],
      check: [`Ask ${contact} about sorghum varieties for the Valley and a buyer before you plant.`],
    }),
  ];
}

function southeast(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "cotton-continuous",
      years: [["cotton"]],
      name: "Cotton every year",
      summary: "Cotton every year.",
      hypothesis: "One crop and one set of equipment, at the cost of pest and weed build-up and bare winters.",
      benefits: ["One crop to manage, with equipment and a gin you already know."],
      gaps: ["Cotton leaves very little residue and your soil is bare from picking in the fall until spring."],
      check: [`Ask ${contact} about nematode and pest build-up in continuous cotton.`],
    }),
    rot(region, {
      id: "cotton-corn",
      years: [["cotton"], ["corn"]],
      summary: "Cotton one year, corn the next.",
      hypothesis: "Corn leaves far more residue than cotton, and switching crops breaks cotton pest cycles.",
      benefits: [
        "Corn leaves far more residue than cotton.",
        "Switching crops breaks cotton insect and nematode cycles.",
      ],
      gaps: ["Corn needs more nitrogen than cotton: your fertilizer bill changes."],
      check: [`Ask ${contact} about nitrogen rates and the best corn hybrids for your soil.`],
    }),
    rot(region, {
      id: "cotton-corn-rye",
      years: [
        ["cotton", "cereal-rye"],
        ["corn", "cereal-rye"],
      ],
      summary: "Keep cotton and corn and sow cereal rye after every harvest.",
      hypothesis:
        "A winter-hardy grass cover cuts bare months, erosion and nitrate loss without changing the cash crops.",
      benefits: ["No change to the cash crops you already sell.", RYE_N],
      gaps: ["Rye sown after cotton picking in November grows little before winter."],
      check: [
        "Kill rye at least 10 days before planting corn (armyworm and nitrogen tie-up).",
        `Ask ${contact} about rye with cotton: it can protect seedlings from blowing sand.`,
      ],
    }),
    rot(region, {
      id: "cotton-soy-wheat",
      years: [["cotton"], ["soybean", "wheat"], ["soybean-dc"]],
      name: "Cotton → Soybean → Wheat / double-crop soybean",
      sequence: ["cotton", "soybean", "wheat", "double-crop soybean"],
      summary: "Cotton, then soybean, then winter wheat followed by a double-crop soybean: four crops in three years.",
      hypothesis:
        "Wheat covers the soil through winter and the double-crop soybean adds a harvest, at the cost of a tight June planting window.",
      benefits: ["Four harvests in three years.", "Your field is green over the second winter."],
      gaps: ["Double-crop soybean yields depend heavily on June rain at planting."],
      check: [
        `Ask ${contact} about the wheat planting date for your county and double-crop soybean varieties.`,
        "Check that your planter can no-till soybeans into wheat straw in June.",
      ],
    }),
  ];
}

function temperate(region: Region): Candidate[] {
  const contact = CONTACT[region];
  const note =
    "This catalog uses a generic northern-hemisphere calendar, moved by half a year in the south: local crops and seasons differ.";
  return [
    rot(region, {
      id: "maize-soy",
      years: [["corn"], ["soybean"]],
      summary: "Maize one year, soybean the next.",
      hypothesis: "Switching a grass and a legume breaks pest cycles and lets the soybean feed the maize.",
      benefits: [
        "Maize after soybean usually needs less fertilizer nitrogen.",
        "Switching crops breaks pest and disease cycles.",
      ],
      gaps: ["Your soil is bare for much of the year between the harvests and the next planting.", note],
      check: [`Ask ${contact} which single change would help this field most.`],
    }),
    rot(region, {
      id: "maize-soy-rye",
      years: [
        ["corn", "cereal-rye"],
        ["soybean", "cereal-rye"],
      ],
      summary: "Keep maize and soybean and sow cereal rye after every harvest.",
      hypothesis:
        "A winter-hardy grass cover cuts bare months, erosion and nitrate loss without changing the cash crops.",
      benefits: ["No change to the cash crops you already sell.", RYE_N],
      gaps: ["How much rye you get depends on how early you can seed it after harvest.", note],
      check: [
        "Kill rye at least 10 days before planting maize.",
        `Ask ${contact} about cover-crop seed and cost-share where you farm.`,
      ],
    }),
    rot(region, {
      id: "wheat-maize-soy",
      years: [[], ["corn"], ["soybean", "wheat"]],
      name: "Wheat → Maize → Soybean",
      sequence: ["wheat", "maize", "soybean"],
      summary: "Three crops in three years: winter wheat, maize, then soybean.",
      hypothesis:
        "A small grain, a grass and a legume in turn break each other's pest and weed cycles and spread market risk.",
      benefits: [
        "A different crop every year breaks pest and weed cycles.",
        "Wheat covers the soil through winter.",
      ],
      gaps: ["Wheat needs a market and harvest equipment of its own.", note],
      check: [`Ask ${contact} which wheat varieties and sowing dates suit your area.`],
    }),
    rot(region, {
      id: "wheat-clover-maize",
      years: [["red-clover"], ["corn", "wheat"]],
      name: "Wheat + red clover cover → Maize",
      sequence: ["wheat", "red clover", "maize"],
      summary: "Winter wheat, a red clover cover after it, then maize that uses the clover's nitrogen.",
      hypothesis:
        "A legume after the wheat harvest replaces part of the maize nitrogen bill and keeps the soil covered until the maize goes in.",
      benefits: [
        "Red clover can supply about 70-150 lb N per acre to the next crop (SARE).",
        "The soil stays covered after the wheat harvest.",
      ],
      gaps: ["Red clover suits cool, moist climates: check that a legume cover does well in your rainfall.", note],
      check: [`Ask ${contact} which legume cover crop works in your climate.`],
    }),
  ];
}

// ------------------------------------------------------------------------------------------------ China
// Hand-written catalogs for China's four main grain regions. There is no field-level crop record for China in
// this app, so the current card is always the region's assumed rotation (see assumed.ts). Benefits and gaps are
// general agronomy for the region, not trial results for the field.

const GRACE_NCP =
  "NASA's GRACE satellites measured groundwater in North China falling by about 2.2 cm of water a year in 2003-2010 (Feng et al. 2013), much of it pumped to irrigate winter wheat.";

function northChinaPlain(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "wheat-maize",
      years: [["corn", "wheat"]],
      name: "Wheat / Maize every year",
      sequence: ["wheat", "maize"],
      summary: "Winter wheat from October to June, then summer maize from June to early October: two crops a year.",
      hypothesis:
        "The standard North China Plain double crop: two grain harvests a year and a field that is green almost all year.",
      benefits: ["Two harvests a year from the same field.", "Wheat covers the soil through winter and spring."],
      gaps: [
        "Winter wheat grows through the dry spring and is usually irrigated from groundwater several times a season.",
        GRACE_NCP,
      ],
      check: [`Ask ${contact} how many irrigations your wheat really needs in a normal spring.`],
    }),
    rot(region, {
      id: "maize-rainfed",
      years: [["corn"]],
      name: "Summer maize only (winter fallow)",
      sequence: ["maize"],
      summary:
        "Leave out the irrigated winter wheat and grow one rain-fed summer maize crop: the 'seasonal fallow' Hebei pays growers to try where groundwater is overdrawn.",
      hypothesis:
        "Maize grows in the July-August rains, so dropping the wheat saves most of the irrigation water at the cost of one harvest.",
      benefits: [
        "Far less groundwater pumped: summer maize is grown mainly on rain.",
        "Lower costs for seed, fertilizer and pumping.",
      ],
      gaps: [
        "One harvest a year instead of two: income falls unless a fallow subsidy makes up for it.",
        "The soil is bare from the maize harvest in October until the next June.",
      ],
      check: [`Ask ${contact} whether your county is in the groundwater-overdraft fallow programme and what it pays.`],
    }),
    rot(region, {
      id: "wheat-soy",
      years: [["soybean-dc", "wheat"]],
      name: "Wheat / Soybean every year",
      sequence: ["wheat", "double-crop soybean"],
      summary: "Winter wheat, then summer soybean instead of maize.",
      hypothesis: "Soybean fixes nitrogen, needs no nitrogen fertilizer and leaves some for the next wheat crop.",
      benefits: ["Soybean needs no nitrogen fertilizer.", "Two harvests a year, as now."],
      gaps: ["Summer soybean usually earns less per hectare than summer maize on the plain."],
      check: [`Ask ${contact} about summer soybean varieties and a buyer near you.`],
    }),
    rot(region, {
      id: "wheat-maize-soy",
      years: [
        ["corn", "wheat"],
        ["soybean-dc", "wheat"],
      ],
      name: "Wheat / Maize → Wheat / Soybean",
      sequence: ["wheat", "maize", "wheat", "double-crop soybean"],
      summary: "Keep winter wheat every year, alternate summer maize and summer soybean.",
      hypothesis:
        "Swapping maize for soybean every other summer breaks maize pest cycles and saves nitrogen while keeping two crops a year.",
      benefits: ["Less nitrogen fertilizer in the soybean years.", "Breaks maize pest and disease cycles."],
      gaps: ["Winter wheat still needs irrigation every spring.", GRACE_NCP],
      check: [`Ask ${contact} how much less nitrogen the wheat after soybean needs.`],
    }),
  ];
}

function northeastChina(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "maize-continuous",
      years: [["corn"]],
      name: "Maize every year",
      summary: "Spring maize every year, sown in late April or May and harvested in late September or October.",
      hypothesis: "One crop and a known market, at the cost of soil organic matter on the black soils and pest build-up.",
      benefits: ["One crop to manage, with equipment and a market you already know."],
      gaps: [
        "The soil is bare for about seven months, from harvest to the next sowing, through the windy, dry spring.",
        "Continuous maize is linked to the thinning of Northeast China's black soils.",
      ],
      check: [`Ask ${contact} about straw return and reduced tillage to protect the black soil.`],
    }),
    rot(region, {
      id: "maize-soy",
      years: [["corn"], ["soybean"]],
      name: "Maize → Soybean",
      sequence: ["maize", "soybean"],
      summary: "Maize one year, soybean the next: the rotation China's crop-rotation pilot (since 2016) subsidises in the Northeast.",
      hypothesis: "Soybean fixes nitrogen for the maize after it, and switching crops breaks pest and disease cycles.",
      benefits: [
        "Maize after soybean usually needs less fertilizer nitrogen.",
        "Switching crops breaks maize pest cycles.",
      ],
      gaps: ["Soybean earns less than maize per hectare without the rotation subsidy."],
      check: [`Ask ${contact} whether your township has the maize-soybean rotation subsidy this year.`],
    }),
    rot(region, {
      id: "maize-maize-soy",
      years: [["corn"], ["corn"], ["soybean"]],
      name: "Maize → Maize → Soybean",
      sequence: ["maize", "maize", "soybean"],
      summary: "Two years of maize, then a year of soybean.",
      hypothesis: "Keeps most of the maize income while still breaking the maize cycle every third year.",
      benefits: ["Two thirds of the years stay in maize.", "Soybean every third year adds some nitrogen and breaks pests."],
      gaps: ["The second maize year needs the full nitrogen rate."],
      check: [`Ask ${contact} which soybean varieties mature before the first frost in your area.`],
    }),
  ];
}

function loessPlateau(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "wheat-fallow",
      years: [["wheat"]],
      name: "Wheat every year (summer fallow)",
      sequence: ["wheat"],
      summary: "Dryland winter wheat sown in September and cut in late June, with the field fallow through the summer rains.",
      hypothesis:
        "The summer fallow stores some of the July-September rain in the deep loess for the next wheat crop.",
      benefits: ["One crop to manage, suited to dryland with no irrigation."],
      gaps: [
        "The field is bare in July-September, the months of the heaviest rain, on some of the most erodible soil in the world.",
        "Only part of the fallow rain stays in the soil; much is lost to evaporation.",
      ],
      check: [`Ask ${contact} about keeping wheat stubble on the field through the fallow.`],
    }),
    rot(region, {
      id: "maize-film",
      years: [["corn"]],
      name: "Spring maize every year (plastic film)",
      sequence: ["maize"],
      summary: "Spring maize sown under plastic film mulch in late April and harvested in late September.",
      hypothesis: "Film mulch keeps soil water in and warms the soil, so maize uses the summer rains that a fallow would lose.",
      benefits: ["Maize grows through the rainy months instead of a bare fallow.", "Film mulch cuts evaporation."],
      gaps: [
        "Plastic film left in the soil builds up over the years unless it is collected.",
        "Bare soil from harvest to sowing over the dry, windy winter.",
      ],
      check: [`Ask ${contact} about recoverable or biodegradable film and maize varieties for your altitude.`],
    }),
    rot(region, {
      id: "maize-wheat",
      years: [["corn", "wheat"], []],
      name: "Spring maize → Winter wheat",
      sequence: ["maize", "wheat", FALLOW_YEAR],
      summary: "Spring maize, winter wheat sown after its harvest, then a summer fallow: two crops in two years.",
      hypothesis: "Switching between a summer and a winter crop breaks each one's pest and weed cycles and spreads the dryland risk.",
      benefits: ["A different crop every year breaks pest and weed cycles.", "Wheat covers the soil through winter."],
      gaps: ["Wheat sown late after the maize harvest has less time to establish before winter."],
      check: [`Ask ${contact} which wheat sowing date works after maize in your area.`],
    }),
    rot(region, {
      id: "wheat-vetch",
      years: [["wheat"], ["hairy-vetch"]],
      name: "Wheat + hairy vetch cover in the fallow year",
      sequence: ["wheat", "hairy vetch"],
      summary: "Wheat, then a legume cover instead of a bare fallow.",
      hypothesis: "A legume cover holds the loess and adds nitrogen, but uses soil water the next wheat crop may need.",
      benefits: ["The soil is covered instead of bare.", "Hairy vetch adds nitrogen for the next crop (SARE)."],
      gaps: [
        "In dryland wheat a cover crop uses soil water that the next wheat crop would have used.",
        "Summer legume green manures (not in our crop table) are what Loess Plateau trials usually test; hairy vetch stands in for them here.",
      ],
      check: [`Ask ${contact} whether a green manure in the fallow pays in your rainfall.`],
    }),
  ];
}

function yangtze(region: Region): Candidate[] {
  const contact = CONTACT[region];
  return [
    rot(region, {
      id: "rice-wheat",
      years: [["rice", "wheat"]],
      name: "Rice / Wheat every year",
      sequence: ["wheat", "rice"],
      summary: "Paddy rice from June to October, winter wheat from November to late May.",
      hypothesis: "The common lower Yangtze double crop: two grain harvests a year.",
      benefits: ["Two harvests a year.", "Wheat covers the soil through winter."],
      gaps: [
        "Flooded rice needs a lot of water (FAO: 900-2,250 mm a season with land preparation) and emits methane, which the scores do not count.",
      ],
      check: [`Ask ${contact} about straw return between rice and wheat.`],
    }),
    rot(region, {
      id: "rice-only",
      years: [["rice"]],
      name: "Rice every year (winter fallow)",
      sequence: ["rice"],
      summary: "One paddy rice crop, the field left fallow over winter.",
      hypothesis: "Less work and fertilizer, at the cost of one harvest and a bare winter.",
      benefits: ["One crop to manage."],
      gaps: ["The field is bare from November to May."],
      check: [`Ask ${contact} whether a winter crop or green manure pays on your field.`],
    }),
    rot(region, {
      id: "rice-vetch",
      years: [["rice", "hairy-vetch"]],
      name: "Rice + winter legume cover",
      sequence: ["rice", "hairy vetch"],
      summary: "Paddy rice, then a winter legume green manure ploughed in before the next rice.",
      hypothesis: "A winter legume covers the soil and replaces part of the rice nitrogen fertilizer.",
      benefits: ["The soil is covered over winter.", "A legume adds nitrogen for the rice."],
      gaps: [
        "Chinese milk vetch is the usual local green manure but is not in our crop table; hairy vetch stands in for it here.",
      ],
      check: [`Ask ${contact} about green manure seed and subsidies.`],
    }),
    rot(region, {
      id: "wheat-maize",
      years: [["corn", "wheat"]],
      name: "Wheat / Maize every year",
      sequence: ["wheat", "maize"],
      summary: "Replace the paddy rice with summer maize after the wheat: a dryland double crop.",
      hypothesis: "Maize needs far less water than flooded rice, so it saves irrigation water and methane.",
      benefits: ["Much less irrigation water than rice.", "No paddy methane."],
      gaps: ["Heavy summer rain on poorly drained paddy soils can waterlog maize."],
      check: [`Ask ${contact} whether your paddy soil drains well enough for maize.`],
    }),
  ];
}

// ---------------------------------------------------------------------------------------- entry point

/**
 * The candidate rotations for a region. For the Piedmont they are derived from `current` (small, realistic
 * changes to what the field grows now); every other region has a fixed catalog. The list may contain a
 * rotation equal to `current`: buildStrategies turns that one into the current card. A current rotation
 * the catalog does not list is added there as id "current".
 */
export function candidatesFor(region: Region, current: { label: string; sequence: string[] }): Candidate[] {
  const parsed = sequenceToYears(current.sequence, region).years;
  const years: Years = parsed.length > 0 ? parsed : ASSUMED[region].years;
  switch (region) {
    case "piedmont":
      return piedmontCandidates(years, region);
    case "choluteca":
      return choluteca(region);
    case "dry-corridor":
    case "tropical":
      return tropics(region);
    case "cornbelt":
      return cornbelt(region, years);
    case "plains":
      return plains(region);
    case "delta":
      return delta(region);
    case "california":
      return california(region);
    case "southeast":
      return southeast(region);
    case "temperate":
      return temperate(region);
    case "north-china-plain":
      return northChinaPlain(region);
    case "northeast-china":
      return northeastChina(region);
    case "loess-plateau":
      return loessPlateau(region);
    case "yangtze":
      return yangtze(region);
  }
}
