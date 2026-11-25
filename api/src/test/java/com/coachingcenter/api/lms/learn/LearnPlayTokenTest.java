package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** The play token matches {@code play-token.ts}: the vectors were made with that file's own steps. */
class LearnPlayTokenTest {

	@Test
	void theVectorsOfThePreviewCodeMatch() {
		assertThat(LearnPlayToken.encode("dQw4w9WgXcQ")).isEqualTo("=gCErowOUoRVagyF");
		assertThat(LearnPlayToken.encode("abc_-XYZ012")).isEqualTo("=skQDdTN1BkPOshE");
		assertThat(LearnPlayToken.encode("a")).isEqualTo("==gE");
	}

	@Test
	void decodingUndoesEncoding() {
		assertThat(LearnPlayToken.decode(LearnPlayToken.encode("dQw4w9WgXcQ"))).isEqualTo("dQw4w9WgXcQ");
		assertThat(LearnPlayToken.decode("=gCErowOUoRVagyF")).isEqualTo("dQw4w9WgXcQ");
	}

}
