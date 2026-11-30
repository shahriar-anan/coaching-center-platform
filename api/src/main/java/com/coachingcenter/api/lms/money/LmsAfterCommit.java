package com.coachingcenter.api.lms.money;

import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Runs a notice once the money has committed, in its own transaction, so a failing notice never undoes a payment. Without a
 * transaction in progress it runs at once. The same rule as the exam orders' {@code AfterCommit}.
 */
@Component
class LmsAfterCommit {

	private final TransactionTemplate requiresNew;

	LmsAfterCommit(PlatformTransactionManager transactions) {
		TransactionTemplate template = new TransactionTemplate(transactions);
		template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
		this.requiresNew = template;
	}

	void run(Runnable action) {
		Runnable work = () -> requiresNew.executeWithoutResult(status -> action.run());
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					work.run();
				}
			});
			return;
		}
		work.run();
	}

}
