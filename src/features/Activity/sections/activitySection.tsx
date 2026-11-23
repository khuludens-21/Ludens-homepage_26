"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import { Pagination } from "@/components/common/Pagination";
import { FilterYearTab } from "@/components/common/FilterYearTab";
import { ActivityCard } from "@/features/Activity/components/activityCard";

import { staggerHalf } from "@/constants/motion";
import { ACTIVITY_LIST, YEAR_LIST } from "@/constants/activity";
import { getCurrentActivities } from "@/features/Activity/utils/pagination";

const FIRST_PAGE = 1;
const ALL_TAB = "전체";
const ITEMS_PER_PAGE = 9;

export default function ActivitySection() {
  const [currentTab, setCurrentTab] = useState<string>(ALL_TAB);
  const [currentPage, setCurrentPage] = useState<number>(FIRST_PAGE);
  const selectedActivityList = currentTab === ALL_TAB ? ACTIVITY_LIST : getCurrentActivities(ACTIVITY_LIST,currentTab);
  const selectTab = (tab:string) => { setCurrentTab(tab); setCurrentPage(FIRST_PAGE); };

  const onClickPage = (page: number) => {
    setCurrentPage(page);
  };

  return (
    <section className="flex flex-col w-full items-center">
      <div className="flex items-center justify-center">
        <FilterYearTab
          currentTab={currentTab}
          setCurrentTab={selectTab}
          tabList={YEAR_LIST}
        />
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          className="w-full mx-auto mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          initial="initial"
          animate="animate"
          exit="exit"
          variants={staggerHalf}
        >
          {selectedActivityList
            .slice(
              (currentPage - 1) * ITEMS_PER_PAGE,
              currentPage * ITEMS_PER_PAGE
            )
            .map((activity) => {
              // year가 배열이면, 이미지 경로용으로 첫 번째 year만 사용한다는 예시
              const yearForPath = Array.isArray(activity.year)
                ? activity.year[0] // <-- changed
                : activity.year;

              return (
                <ActivityCard
                  key={activity.title}
                  // encodeURIComponent로 title을 안전하게 인코딩
                  img={`/images/activity/${yearForPath}/${encodeURIComponent(
                    activity.title
                  )}/thumbnail.webp`}
                  title={activity.title}
                  type={activity.type}
                  year={activity.year}
                  date={activity.date}
                />
              );
            })}
        </motion.div>
      </AnimatePresence>
      <Pagination
        numberOfPages={Math.ceil(selectedActivityList.length / ITEMS_PER_PAGE)}
        currentPage={currentPage}
        handlePageClick={onClickPage}
      />
    </section>
  );
}
