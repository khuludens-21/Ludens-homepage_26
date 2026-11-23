export function homeActivityImages(settings) {
  return {
    STUDY_IMAGE: {image: '/assets/activity/activity-36.webp', alt: '컴퓨터 실습실에서 진행하는 루덴스 유니티 스터디'},
    TEAM_IMAGE: {image: settings.hero_image, alt: '팀 프로젝트를 공유하는 루덴스 부원들'},
    INDUSTRY_IMAGE: {image: '/assets/activity/activity-40.webp', alt: '펄어비스 커피챗에 참여한 루덴스 부원들의 단체사진'},
    COMMUNITY_IMAGE: {image: '/assets/activity/community-gathering.webp', alt: '친목 모임에서 함께 단체사진을 찍는 루덴스 부원들', className: 'home-community-photo'},
  };
}
